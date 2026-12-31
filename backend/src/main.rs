use std::net::SocketAddr;
use std::sync::Arc;
use std::time::Duration;

use backend_my_house::{
    app_server::AppServer,
    app_state::AppState,
    config::{AppConfig, AppEnv},
    infra::cache::{
        build_admin_login_attempt_cache, build_auth_challenge_cache, build_cache_provider,
        build_contact_reveal_rate_limit_cache, build_email_send_cache, build_ip_rate_limit_cache,
        build_otp_attempt_cache, build_otp_rate_limit_cache, build_refresh_replay_cache, AppCache,
    },
    infra::db,
    infra::mailer::{register_email_send_counters, Mailer},
    infra::metrics,
    infra::storage::build_storage_provider,
    middleware::metrics::register_http_response_counters,
    modules::{notifications, users},
};
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt, EnvFilter, Layer};

#[tokio::main]
async fn main() {
    // ── 1. Resolve deployment phase from the REAL environment
    let app_env = AppEnv::from_real_env().unwrap_or_else(|err| {
        eprintln!("FATAL — APP_ENV: {err}");
        std::process::exit(1);
    });

    // ── 2. Load .env ONLY in dev
    //
    // In staging/prod, variables are injected by the orchestrator; loading a
    // .env file would silently override them — a security and ops hazard.
    if app_env.is_dev() {
        match dotenvy::dotenv() {
            Ok(path) => eprintln!("[dev] Loaded .env from {}", path.display()),
            Err(e) => eprintln!("[dev] No .env file found ({e}), using OS environment"),
        }
    }

    // ── 3. Initialise structured logging ─────────────────────────────────────
    //
    // Logging is initialised after dotenvy so that RUST_LOG from .env is
    // already in the environment when EnvFilter reads it.
    // Format is JSON in staging/production (machine-parseable for whatever
    let fmt_layer = if app_env.is_dev() {
        tracing_subscriber::fmt::layer().pretty().boxed()
    } else {
        tracing_subscriber::fmt::layer().json().boxed()
    };

    tracing_subscriber::registry()
        .with(EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()))
        .with(fmt_layer)
        .init();

    // ── 4. Fail-fast config loading ───────────────────────────────────────────
    //
    // app_env is passed in so AppConfig stores it without a second env::var.
    let config = AppConfig::from_env(app_env).unwrap_or_else(|err| {
        eprintln!("FATAL — configuration error: {err}");
        std::process::exit(1);
    });

    let addr = SocketAddr::from(([0, 0, 0, 0], config.app_port));

    // ── 4b. Metrics recorder and internal listener ────────────────────────────
    //
    // Bound before the database connects, so a taken METRICS_ADDR fails fast.
    let metrics_handle = metrics::install_recorder().unwrap_or_else(|err| {
        eprintln!("FATAL — metrics recorder: {err}");
        std::process::exit(1);
    });
    register_http_response_counters();
    register_email_send_counters(&notifications::service::EMAIL_TEMPLATES);
    let metrics_listener = tokio::net::TcpListener::bind(config.metrics_addr)
        .await
        .unwrap_or_else(|err| {
            eprintln!(
                "FATAL — cannot bind METRICS_ADDR {}: {err}",
                config.metrics_addr
            );
            std::process::exit(1);
        });
    tracing::info!("Metrics served on {}/metrics", config.metrics_addr);
    let served_handle = metrics_handle.clone();
    tokio::spawn(async move {
        if let Err(err) = metrics::serve_metrics(metrics_listener, served_handle).await {
            tracing::error!(error = %err, "metrics listener stopped");
        }
    });

    // ── 5. Connect to PostgreSQL and run pending migrations ──────────────────
    let db_pool = db::connect_db(&config.database_url)
        .await
        .unwrap_or_else(|err| {
            eprintln!("FATAL — database connection failed: {err}");
            std::process::exit(1);
        });
    tracing::info!("Connected to PostgreSQL — migrations applied");
    metrics::spawn_sampler(metrics_handle, db_pool.clone());

    // ── 5b. Bootstrap the admin account
    users::service::bootstrap_admin(&db_pool, &config)
        .await
        .unwrap_or_else(|err| {
            eprintln!("FATAL — admin bootstrap failed: {err}");
            std::process::exit(1);
        });

    // ── 6. Build the SMTP mailer
    let mailer = Mailer::new(&config.smtp).unwrap_or_else(|err| {
        eprintln!("FATAL — mailer configuration error: {err}");
        std::process::exit(1);
    });

    // ── 7. Select infra providers (storage, cache)
    //
    // Engine choice happens once, here, at process startup — not inside
    // `AppState::new`, so swapping `STORAGE_PROVIDER` or a future cache
    // backend never touches `AppState`'s construction logic.
    let storage = build_storage_provider(&config);
    let cache = AppCache::new(
        build_cache_provider(),
        build_refresh_replay_cache(),
        build_auth_challenge_cache(Duration::from_secs(config.auth.otp_ttl_seconds)),
        build_otp_rate_limit_cache(Duration::from_secs(config.auth.otp_rate_limit_seconds)),
        build_otp_attempt_cache(),
        build_ip_rate_limit_cache(Duration::from_secs(config.rate_limit.window_seconds)),
        build_contact_reveal_rate_limit_cache(Duration::from_secs(
            config.rate_limit.contact_reveal_window_seconds,
        )),
        build_admin_login_attempt_cache(),
        build_email_send_cache(),
    );

    // ── 8. Build shared state and start the server ────────────────────────────
    let state = AppState::new(config, db_pool, Arc::new(mailer), storage, cache);
    let server = AppServer::new(state, addr);

    if let Err(e) = server.run().await {
        eprintln!("Server failed: {e}");
        std::process::exit(1);
    }
}
