//! Counts every HTTP response by method, route template and status, and times
//! every request, including responses that inner layers build themselves.

use std::time::Instant;

use axum::extract::{MatchedPath, Request};
use axum::http::Method;
use axum::middleware::Next;
use axum::response::Response;

use crate::infra::metrics::{HTTP_REQUESTS_TOTAL, HTTP_REQUEST_DURATION_SECONDS};

/// Route label of a request that matched no route.
const UNMATCHED_ROUTE: &str = "unmatched";
/// Method label of any method outside the standard set.
const OTHER_METHOD: &str = "OTHER";

/// Keeps the label set bounded: a client can send any method token.
fn method_label(method: &Method) -> &'static str {
    match *method {
        Method::GET => "GET",
        Method::POST => "POST",
        Method::PUT => "PUT",
        Method::PATCH => "PATCH",
        Method::DELETE => "DELETE",
        Method::HEAD => "HEAD",
        Method::OPTIONS => "OPTIONS",
        Method::CONNECT => "CONNECT",
        Method::TRACE => "TRACE",
        _ => OTHER_METHOD,
    }
}

/// Returns the route template, such as `/api/v1/listings/{id}`, so ids never reach a label.
fn route_label(matched_path: Option<&MatchedPath>) -> String {
    matched_path.map_or_else(
        || UNMATCHED_ROUTE.to_owned(),
        |path| path.as_str().to_owned(),
    )
}

/// Axum middleware: records [`HTTP_REQUESTS_TOTAL`] and [`HTTP_REQUEST_DURATION_SECONDS`].
pub async fn record_http_metrics(request: Request, next: Next) -> Response {
    let method = method_label(request.method());
    let route = route_label(request.extensions().get::<MatchedPath>());
    let started = Instant::now();

    let response = next.run(request).await;

    metrics::histogram!(HTTP_REQUEST_DURATION_SECONDS, "method" => method, "route" => route.clone())
        .record(started.elapsed().as_secs_f64());
    metrics::counter!(
        HTTP_REQUESTS_TOTAL,
        "method" => method,
        "route" => route,
        "status" => response.status().as_str().to_owned(),
    )
    .increment(1);

    response
}

#[cfg(test)]
mod tests {
    use std::net::SocketAddr;
    use std::time::Duration;

    use axum::body::Body;
    use axum::extract::connect_info::MockConnectInfo;
    use axum::http::{header, HeaderValue, Request as HttpRequest, StatusCode};
    use axum::routing::get;
    use axum::Router;
    use metrics_exporter_prometheus::PrometheusBuilder;
    use tower::ServiceExt;
    use tower_http::cors::CorsLayer;

    use super::*;
    use crate::infra::cache::build_ip_rate_limit_cache;
    use crate::middleware::rate_limit::{rate_limit, RateLimitState};

    /// Rate limit innermost, then CORS, then metrics outermost.
    fn app(max_requests: u32) -> Router {
        let rate_limit_state = RateLimitState::new(
            max_requests,
            Duration::from_secs(60),
            Vec::new(),
            build_ip_rate_limit_cache(Duration::from_secs(60)),
        );
        Router::new()
            .route("/listings/{id}", get(|| async { "ok" }))
            .layer(axum::middleware::from_fn_with_state(
                rate_limit_state,
                rate_limit,
            ))
            .layer(
                CorsLayer::new()
                    .allow_origin(HeaderValue::from_static("http://localhost"))
                    .allow_methods([Method::GET]),
            )
            .layer(axum::middleware::from_fn(record_http_metrics))
            .layer(MockConnectInfo(SocketAddr::from(([127, 0, 0, 1], 4000))))
    }

    fn request(method: &str, uri: &str) -> HttpRequest<Body> {
        HttpRequest::builder()
            .method(method)
            .uri(uri)
            .body(Body::empty())
            .unwrap()
    }

    /// Sends `requests` in order through `app` and renders what was recorded.
    fn render_after(app: Router, requests: Vec<HttpRequest<Body>>) -> (Vec<StatusCode>, String) {
        let recorder = PrometheusBuilder::new().build_recorder();
        let handle = recorder.handle();
        let runtime = tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .unwrap();
        let statuses = metrics::with_local_recorder(&recorder, || {
            runtime.block_on(async {
                let mut statuses = Vec::new();
                for request in requests {
                    statuses.push(app.clone().oneshot(request).await.unwrap().status());
                }
                statuses
            })
        });
        (statuses, handle.render())
    }

    #[test]
    fn labels_use_the_route_template_not_the_concrete_path() {
        let (statuses, output) = render_after(app(10), vec![request("GET", "/listings/42")]);
        assert_eq!(statuses, [StatusCode::OK]);
        assert!(output.contains(
            r#"http_requests_total{method="GET",route="/listings/{id}",status="200"} 1"#
        ));
        assert!(!output.contains("/listings/42"));
    }

    #[test]
    fn unmatched_paths_and_unknown_methods_share_fixed_labels() {
        let (_, output) = render_after(
            app(10),
            vec![
                request("GET", "/no/such/route"),
                request("BREW", "/listings/1"),
            ],
        );
        assert!(output
            .contains(r#"http_requests_total{method="GET",route="unmatched",status="404"} 1"#));
        assert!(output.contains(r#"method="OTHER",route="/listings/{id}""#));
        assert!(!output.contains("/no/such/route"));
        assert!(!output.contains("BREW"));
    }

    #[test]
    fn rate_limited_responses_are_counted() {
        let (statuses, output) = render_after(
            app(1),
            vec![request("GET", "/listings/1"), request("GET", "/listings/1")],
        );
        assert_eq!(statuses, [StatusCode::OK, StatusCode::TOO_MANY_REQUESTS]);
        assert!(output.contains(
            r#"http_requests_total{method="GET",route="/listings/{id}",status="429"} 1"#
        ));
    }

    #[test]
    fn cors_preflight_answered_by_the_cors_layer_is_counted() {
        let preflight = HttpRequest::builder()
            .method("OPTIONS")
            .uri("/listings/1")
            .header(header::ORIGIN, "http://evil.example")
            .header(header::ACCESS_CONTROL_REQUEST_METHOD, "GET")
            .body(Body::empty())
            .unwrap();
        let (statuses, output) = render_after(app(10), vec![preflight]);
        assert_eq!(statuses, [StatusCode::OK]);
        assert!(output.contains(
            r#"http_requests_total{method="OPTIONS",route="/listings/{id}",status="200"} 1"#
        ));
    }

    #[test]
    fn durations_are_labelled_by_method_and_route_only() {
        let (_, output) = render_after(app(10), vec![request("GET", "/listings/1")]);
        assert!(output.contains(
            r#"http_request_duration_seconds_count{method="GET",route="/listings/{id}"} 1"#
        ));
    }
}
