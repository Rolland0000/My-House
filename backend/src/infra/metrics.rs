//! Prometheus metrics: the global recorder, the internal `/metrics` listener
//! and the background task that keeps both the recorder and the pool gauges fresh.

use std::time::{Duration, SystemTime, UNIX_EPOCH};

use axum::http::header;
use axum::routing::get;
use axum::Router;
use metrics_exporter_prometheus::{BuildError, Matcher, PrometheusBuilder, PrometheusHandle};
use sqlx::PgPool;
use tokio::net::TcpListener;
use tokio::time::MissedTickBehavior;

use crate::infra::db;

/// Counter of HTTP responses, labelled by `method`, `route` and `status`.
pub const HTTP_REQUESTS_TOTAL: &str = "http_requests_total";
/// Counter of HTTP responses by status `class` (`2xx`, `5xx`, …), at 0 from startup.
/// [`HTTP_REQUESTS_TOTAL`] creates a series on its first error, so `increase()` misses
/// that first burst; alerts use this one.
pub const HTTP_RESPONSES_TOTAL: &str = "http_responses_total";
/// Histogram of HTTP request durations, labelled by `method` and `route`.
pub const HTTP_REQUEST_DURATION_SECONDS: &str = "http_request_duration_seconds";
/// Gauge of database pool connections, labelled by `state` (`idle`, `in_use`).
pub const DB_POOL_CONNECTIONS: &str = "db_pool_connections";
/// Gauge of the pool's connection limit. The pool opens connections on demand, so
/// zero idle means exhausted only once `in_use` reaches this limit.
pub const DB_POOL_MAX_CONNECTIONS: &str = "db_pool_max_connections";
/// Gauge at 1 when PostgreSQL answers, 0 when it does not.
pub const DB_UP: &str = "db_up";
/// Unix time at which the process started, in seconds.
pub const PROCESS_START_TIME_SECONDS: &str = "process_start_time_seconds";

/// Upper bounds of the duration buckets, from 5 ms to 30 s. With explicit buckets
/// the exporter renders a histogram, which Prometheus can aggregate into a global p95.
const HTTP_DURATION_BUCKETS_SECONDS: [f64; 12] = [
    0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0, 30.0,
];

/// Content type of the Prometheus text format. Prometheus 3 fails a scrape whose
/// type it does not recognise, so the format version is stated explicitly.
const EXPOSITION_CONTENT_TYPE: &str = "text/plain; version=0.0.4; charset=utf-8";

/// How often the recorder runs its upkeep and the pool gauges are sampled.
const SAMPLE_INTERVAL: Duration = Duration::from_secs(10);

/// Builds the Prometheus recorder with histogram buckets for request durations.
fn recorder_builder() -> Result<PrometheusBuilder, BuildError> {
    PrometheusBuilder::new().set_buckets_for_metric(
        Matcher::Full(HTTP_REQUEST_DURATION_SECONDS.to_string()),
        &HTTP_DURATION_BUCKETS_SECONDS,
    )
}

/// Installs the global recorder and records the process start time.
/// Until it runs, the metric macros record nothing.
pub fn install_recorder() -> Result<PrometheusHandle, BuildError> {
    let handle = recorder_builder()?.install_recorder()?;
    record_process_start_time();
    Ok(handle)
}

fn record_process_start_time() {
    let started_at = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs_f64();
    metrics::gauge!(PROCESS_START_TIME_SECONDS).set(started_at);
}

/// Serves the current metrics at `GET /metrics` on `listener`. Returns only on an I/O error.
pub async fn serve_metrics(listener: TcpListener, handle: PrometheusHandle) -> std::io::Result<()> {
    axum::serve(listener, metrics_router(handle)).await
}

fn metrics_router(handle: PrometheusHandle) -> Router {
    Router::new().route(
        "/metrics",
        get(move || {
            let handle = handle.clone();
            async move {
                (
                    [(header::CONTENT_TYPE, EXPOSITION_CONTENT_TYPE)],
                    handle.render(),
                )
            }
        }),
    )
}

/// Every [`SAMPLE_INTERVAL`], runs the recorder's upkeep, samples the pool and probes the database.
pub fn spawn_sampler(handle: PrometheusHandle, pool: PgPool) {
    let max_connections = pool.options().get_max_connections();
    metrics::gauge!(DB_POOL_MAX_CONNECTIONS).set(max_connections);
    tokio::spawn(async move {
        let mut interval = tokio::time::interval(SAMPLE_INTERVAL);
        interval.set_missed_tick_behavior(MissedTickBehavior::Delay);
        loop {
            interval.tick().await;
            handle.run_upkeep();
            record_pool_connections(pool.size(), pool.num_idle());
            let answered = db::ping(&pool).await.is_ok();
            if let Some(up) =
                database_state(answered, pool.size(), pool.num_idle(), max_connections)
            {
                metrics::gauge!(DB_UP).set(up);
            }
        }
    });
}

/// Value for [`DB_UP`], or `None` to keep the previous one: when the probe could not get
/// a connection because the pool is saturated, it says nothing about the database.
fn database_state(answered: bool, size: u32, idle: usize, max_connections: u32) -> Option<f64> {
    let saturated = size >= max_connections && idle == 0;
    match (answered, saturated) {
        (true, _) => Some(1.0),
        (false, false) => Some(0.0),
        (false, true) => None,
    }
}

/// `size` and `idle` are read separately, so `idle` can briefly exceed `size`.
fn record_pool_connections(size: u32, idle: usize) {
    let idle = u32::try_from(idle).unwrap_or(u32::MAX);
    metrics::gauge!(DB_POOL_CONNECTIONS, "state" => "idle").set(idle);
    metrics::gauge!(DB_POOL_CONNECTIONS, "state" => "in_use").set(size.saturating_sub(idle));
}

#[cfg(test)]
mod tests {
    use axum::body::Body;
    use axum::http::Request;
    use tower::ServiceExt;

    use super::*;

    #[tokio::test]
    async fn metrics_endpoint_states_the_exposition_format_version() {
        let handle = recorder_builder().unwrap().build_recorder().handle();
        let request = Request::builder()
            .uri("/metrics")
            .body(Body::empty())
            .unwrap();
        let response = metrics_router(handle).oneshot(request).await.unwrap();
        assert_eq!(
            response.headers()[header::CONTENT_TYPE],
            EXPOSITION_CONTENT_TYPE
        );
    }

    fn render_with(record: impl FnOnce()) -> String {
        let recorder = recorder_builder()
            .expect("the duration buckets are not empty")
            .build_recorder();
        let handle = recorder.handle();
        metrics::with_local_recorder(&recorder, record);
        handle.render()
    }

    #[test]
    fn request_durations_render_as_a_histogram() {
        let output = render_with(|| {
            metrics::histogram!(HTTP_REQUEST_DURATION_SECONDS, "method" => "GET", "route" => "/health")
                .record(0.02);
        });
        assert!(output.contains("# TYPE http_request_duration_seconds histogram"));
        assert!(output.contains(
            r#"http_request_duration_seconds_bucket{method="GET",route="/health",le="0.025"} 1"#
        ));
    }

    #[test]
    fn pool_gauges_split_idle_and_in_use() {
        let output = render_with(|| record_pool_connections(7, 3));
        assert!(output.contains(r#"db_pool_connections{state="idle"} 3"#));
        assert!(output.contains(r#"db_pool_connections{state="in_use"} 4"#));
    }

    #[test]
    fn in_use_never_goes_negative_when_idle_is_read_after_a_release() {
        let output = render_with(|| record_pool_connections(2, 3));
        assert!(output.contains(r#"db_pool_connections{state="in_use"} 0"#));
    }

    #[test]
    fn a_failed_probe_counts_as_down_unless_the_pool_is_saturated() {
        assert_eq!(database_state(true, 10, 0, 10), Some(1.0));
        assert_eq!(database_state(false, 3, 1, 10), Some(0.0));
        assert_eq!(database_state(false, 10, 0, 10), None);
    }

    #[test]
    fn process_start_time_is_a_recent_unix_timestamp() {
        let output = render_with(record_process_start_time);
        let value: f64 = output
            .lines()
            .find_map(|line| line.strip_prefix("process_start_time_seconds "))
            .expect("the gauge is rendered")
            .parse()
            .expect("the value is a number");
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_secs_f64();
        assert!((now - value).abs() < 60.0);
    }
}
