use std::time::Duration;

use axum::Router;
use tower_http::timeout::RequestBodyTimeoutLayer;
use utoipa::OpenApi;
use utoipa_axum::router::OpenApiRouter;
use utoipa_axum::routes;
use utoipa_swagger_ui::SwaggerUi;

use crate::api_doc::ApiDoc;
use crate::app_state::AppState;
use crate::infra::health;
use crate::middleware::cors::build_cors_layer;
use crate::middleware::logging::request_id;
use crate::middleware::metrics::record_http_metrics;
use crate::middleware::rate_limit::{rate_limit, RateLimitState};
use crate::middleware::timeout::{request_deadline, REQUEST_BODY_IDLE_TIMEOUT};
use crate::modules::{admin, auth, contact, listings, media, owner_requests, users};

/// Merges the module routers under `/api/v1` and returns the router with the
/// collected OpenAPI schema.
///
/// Each module owns its routes, public and protected. Role checks run inline
/// in the handlers, and each route in a module router is tagged with its
/// access level. `/health` stays outside the prefix to match the dedicated
/// `location /health` block in the prod nginx config.
///
/// Building this graph never touches `AppState` (only `.with_state()` does),
/// so [`openapi_spec`] can reuse it without a database or a running server.
fn merged_router() -> (Router<AppState>, utoipa::openapi::OpenApi) {
    let api_v1 = OpenApiRouter::new()
        .merge(auth::router::router())
        .merge(listings::router::router())
        .merge(users::router::router())
        .merge(owner_requests::router::router())
        .merge(media::router::router())
        .merge(admin::router::router())
        .merge(contact::router::router());

    OpenApiRouter::with_openapi(ApiDoc::openapi())
        .routes(routes!(health::check))
        .nest("/api/v1", api_v1)
        .split_for_parts()
}

/// Assembles all sub-routers and applies global middleware layers.
///
/// Global layers (tracing, CORS, request-id, rate-limit, …) are applied
/// here via `.layer()` on the final router so that they run for every
/// request regardless of role.
///
/// The Swagger UI (which also serves the raw schema at
/// `/api/docs/openapi.json`) is mounted in development only: staging is as
/// reachable as production, and the frontend generates its types from a dev
/// backend or from the committed schema.
pub fn build_router(state: AppState) -> Router {
    let (router, openapi) = merged_router();

    let router = if state.config().app_env.is_dev() {
        router.merge(SwaggerUi::new("/api/docs").url("/api/docs/openapi.json", openapi))
    } else {
        router
    };

    let cors = build_cors_layer(state.config());
    let rate_limit_state = RateLimitState::new(
        state.config().rate_limit.max_requests,
        Duration::from_secs(state.config().rate_limit.window_seconds),
        state.config().rate_limit.trusted_proxies.clone(),
        state.cache().ip_rate_limit(),
    );

    router
        .layer(axum::middleware::from_fn_with_state(
            rate_limit_state,
            rate_limit,
        ))
        .layer(axum::middleware::from_fn(request_deadline))
        .layer(RequestBodyTimeoutLayer::new(REQUEST_BODY_IDLE_TIMEOUT))
        .layer(axum::middleware::from_fn(request_id))
        .layer(cors)
        .layer(axum::middleware::from_fn(record_http_metrics))
        .with_state(state)
}

/// Returns the OpenAPI schema without booting a database or HTTP server.
///
/// Backs `src/bin/gen_openapi.rs`, which CI uses to detect drift between
/// `docs/openapi.json` and the router's route annotations.
pub fn openapi_spec() -> utoipa::openapi::OpenApi {
    merged_router().1
}

#[cfg(test)]
mod tests {
    use std::net::SocketAddr;
    use std::sync::Arc;

    use axum::body::Body;
    use axum::extract::connect_info::MockConnectInfo;
    use axum::http::{Request, StatusCode};
    use metrics_exporter_prometheus::PrometheusBuilder;
    use sqlx::PgPool;
    use tower::ServiceExt;

    use super::*;
    use crate::config::test_support::{set_valid_env, ENV_LOCK};
    use crate::config::{AppConfig, AppEnv};
    use crate::infra::cache::{
        build_admin_login_attempt_cache, build_auth_challenge_cache, build_cache_provider,
        build_contact_reveal_rate_limit_cache, build_email_send_cache, build_ip_rate_limit_cache,
        build_otp_attempt_cache, build_otp_rate_limit_cache, build_refresh_replay_cache, AppCache,
    };
    use crate::infra::mailer::Mailer;
    use crate::infra::storage::LocalFsStorage;

    const WINDOW: Duration = Duration::from_secs(60);

    /// The real router with a rate limit of two requests and a pool that never connects.
    fn router_allowing_two_requests() -> Router {
        let config = {
            let _guard = ENV_LOCK.lock().unwrap();
            set_valid_env();
            std::env::set_var("RATE_LIMIT_MAX_REQUESTS", "2");
            AppConfig::from_env(AppEnv::Development).expect("valid test config")
        };
        let mailer = Mailer::new(&config.smtp).expect("valid test SMTP config");
        let cache = AppCache::new(
            build_cache_provider(),
            build_refresh_replay_cache(),
            build_auth_challenge_cache(WINDOW),
            build_otp_rate_limit_cache(WINDOW),
            build_otp_attempt_cache(),
            build_ip_rate_limit_cache(WINDOW),
            build_contact_reveal_rate_limit_cache(WINDOW),
            build_admin_login_attempt_cache(),
            build_email_send_cache(),
        );
        let state = AppState::new(
            config,
            PgPool::connect_lazy("postgres://localhost/unused").unwrap(),
            Arc::new(mailer),
            Arc::new(LocalFsStorage::new(std::env::temp_dir(), "/media")),
            cache,
        );
        build_router(state).layer(MockConnectInfo(SocketAddr::from(([127, 0, 0, 1], 4000))))
    }

    #[test]
    fn metrics_layer_sits_outside_the_rate_limit() {
        let recorder = PrometheusBuilder::new().build_recorder();
        let handle = recorder.handle();
        let runtime = tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .unwrap();
        let statuses = metrics::with_local_recorder(&recorder, || {
            runtime.block_on(async {
                let app = router_allowing_two_requests();
                let mut statuses = Vec::new();
                for uri in ["/api/v1/listings/not-a-uuid", "/nope", "/nope"] {
                    let request = Request::builder().uri(uri).body(Body::empty()).unwrap();
                    statuses.push(app.clone().oneshot(request).await.unwrap().status());
                }
                statuses
            })
        });

        assert_eq!(statuses[2], StatusCode::TOO_MANY_REQUESTS);
        let output = handle.render();
        assert!(output.contains(r#"route="/api/v1/listings/{id}""#));
        assert!(output
            .contains(r#"http_requests_total{method="GET",route="unmatched",status="404"} 1"#));
        assert!(output
            .contains(r#"http_requests_total{method="GET",route="unmatched",status="429"} 1"#));
    }
}
