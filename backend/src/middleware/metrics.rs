//! Counts every HTTP request by method, route template and status, and times it,
//! including responses that inner layers build and requests that never get one.

use std::time::Instant;

use axum::extract::{MatchedPath, Request};
use axum::http::{Method, StatusCode};
use axum::middleware::Next;
use axum::response::Response;

use crate::infra::metrics::{
    HTTP_REQUESTS_TOTAL, HTTP_REQUEST_DURATION_SECONDS, HTTP_RESPONSES_TOTAL,
};

/// Route label of a request that matched no route.
const UNMATCHED_ROUTE: &str = "unmatched";
/// Method label of any method outside the standard set.
const OTHER_METHOD: &str = "OTHER";
/// Status label of a request dropped before its response, as nginx logs a client
/// that closed the connection. It also covers nginx giving up on a slow response.
const CLIENT_CLOSED_REQUEST: &str = "499";
/// Status label of a panicking handler. No response leaves; nginx answers 502.
const PANICKED: &str = "500";

/// Every value of the `class` label of [`HTTP_RESPONSES_TOTAL`].
const STATUS_CLASSES: [&str; 5] = ["1xx", "2xx", "3xx", "4xx", "5xx"];

/// Creates every status class at 0, so `increase()` sees the first error.
pub fn register_http_response_counters() {
    for class in STATUS_CLASSES {
        metrics::counter!(HTTP_RESPONSES_TOTAL, "class" => class).increment(0);
    }
}

/// Class of a status label, such as `5xx` for `503`.
fn status_class(status: &str) -> &'static str {
    STATUS_CLASSES
        .into_iter()
        .find(|class| class.as_bytes().first() == status.as_bytes().first())
        .unwrap_or("5xx")
}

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

/// Records one request when dropped, so a panic or a closed connection, which
/// both end the middleware before it sees a response, still count.
struct RequestRecorder {
    method: &'static str,
    route: String,
    started: Instant,
    status: Option<StatusCode>,
}

impl Drop for RequestRecorder {
    fn drop(&mut self) {
        let status = match &self.status {
            Some(status) => status.as_str().to_owned(),
            None if std::thread::panicking() => PANICKED.to_owned(),
            None => CLIENT_CLOSED_REQUEST.to_owned(),
        };
        let route = std::mem::take(&mut self.route);
        metrics::counter!(HTTP_RESPONSES_TOTAL, "class" => status_class(&status)).increment(1);
        metrics::histogram!(HTTP_REQUEST_DURATION_SECONDS, "method" => self.method, "route" => route.clone())
            .record(self.started.elapsed().as_secs_f64());
        metrics::counter!(
            HTTP_REQUESTS_TOTAL,
            "method" => self.method,
            "route" => route,
            "status" => status,
        )
        .increment(1);
    }
}

/// Axum middleware: records [`HTTP_REQUESTS_TOTAL`], [`HTTP_RESPONSES_TOTAL`] and
/// [`HTTP_REQUEST_DURATION_SECONDS`].
pub async fn record_http_metrics(request: Request, next: Next) -> Response {
    let mut recorder = RequestRecorder {
        method: method_label(request.method()),
        route: route_label(request.extensions().get::<MatchedPath>()),
        started: Instant::now(),
        status: None,
    };

    let response = next.run(request).await;
    recorder.status = Some(response.status());
    response
}

#[cfg(test)]
mod tests {
    use std::net::SocketAddr;
    use std::time::Duration;

    use axum::body::Body;
    use axum::extract::connect_info::MockConnectInfo;
    use axum::http::{header, HeaderValue, Request as HttpRequest};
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
    fn every_status_class_starts_at_zero() {
        let recorder = PrometheusBuilder::new().build_recorder();
        let handle = recorder.handle();
        metrics::with_local_recorder(&recorder, register_http_response_counters);
        let output = handle.render();
        for class in STATUS_CLASSES {
            assert!(output.contains(&format!(r#"http_responses_total{{class="{class}"}} 0"#)));
        }
    }

    #[test]
    fn statuses_fall_in_their_class() {
        assert_eq!(status_class("204"), "2xx");
        assert_eq!(status_class(CLIENT_CLOSED_REQUEST), "4xx");
        assert_eq!(status_class(PANICKED), "5xx");
    }

    #[test]
    fn responses_are_counted_by_class() {
        let (_, output) = render_after(
            app(1),
            vec![request("GET", "/listings/1"), request("GET", "/listings/1")],
        );
        assert!(output.contains(r#"http_responses_total{class="2xx"} 1"#));
        assert!(output.contains(r#"http_responses_total{class="4xx"} 1"#));
    }

    #[test]
    fn durations_are_labelled_by_method_and_route_only() {
        let (_, output) = render_after(app(10), vec![request("GET", "/listings/1")]);
        assert!(output.contains(
            r#"http_request_duration_seconds_count{method="GET",route="/listings/{id}"} 1"#
        ));
    }

    #[test]
    fn a_panicking_handler_counts_as_500() {
        let app = Router::new()
            .route(
                "/boom",
                get(|| async {
                    if true {
                        panic!("test panic");
                    }
                }),
            )
            .layer(axum::middleware::from_fn(record_http_metrics));
        let output = render_interrupted(async move {
            let request = tokio::spawn(app.oneshot(request("GET", "/boom")));
            assert!(request.await.unwrap_err().is_panic());
        });
        assert!(
            output.contains(r#"http_requests_total{method="GET",route="/boom",status="500"} 1"#)
        );
        assert!(
            output.contains(r#"http_request_duration_seconds_count{method="GET",route="/boom"} 1"#)
        );
    }

    #[test]
    fn a_request_dropped_before_its_response_counts_as_499() {
        let app = Router::new()
            .route("/slow", get(std::future::pending::<()>))
            .layer(axum::middleware::from_fn(record_http_metrics));
        let output = render_interrupted(async move {
            let response = app.oneshot(request("GET", "/slow"));
            assert!(tokio::time::timeout(Duration::from_millis(20), response)
                .await
                .is_err());
        });
        assert!(
            output.contains(r#"http_requests_total{method="GET",route="/slow",status="499"} 1"#)
        );
        assert!(
            output.contains(r#"http_request_duration_seconds_count{method="GET",route="/slow"} 1"#)
        );
    }

    /// Runs `scenario`, whose request never yields a response, and renders what was recorded.
    fn render_interrupted(scenario: impl std::future::Future<Output = ()>) -> String {
        let recorder = PrometheusBuilder::new().build_recorder();
        let handle = recorder.handle();
        let runtime = tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .unwrap();
        metrics::with_local_recorder(&recorder, || runtime.block_on(scenario));
        handle.render()
    }
}
