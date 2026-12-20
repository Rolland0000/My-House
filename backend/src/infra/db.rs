use std::io;
use std::time::Duration;

use sqlx::postgres::PgPoolOptions;
use sqlx::PgPool;

const MAX_CONNECTIONS: u32 = 10;

/// Longest wait for the answer to [`ping`]. Kept under the 3 s timeout of the Docker
/// healthcheck, so a hung database yields a 503 rather than an abandoned request.
const PING_TIMEOUT: Duration = Duration::from_secs(2);

/// Creates a PostgreSQL connection pool from the provided DSN.
///
/// Runs pending migrations from `migrations/` before returning the pool,
/// ensuring the schema is always up-to-date at startup.
pub async fn connect_db(database_url: &str) -> Result<PgPool, sqlx::Error> {
    let pool = PgPoolOptions::new()
        .max_connections(MAX_CONNECTIONS)
        .connect(database_url)
        .await?;

    sqlx::migrate!().run(&pool).await?;

    Ok(pool)
}

/// Checks that PostgreSQL answers `SELECT 1` within [`PING_TIMEOUT`], the wait for a
/// pool connection included. The pool alone would wait 30 s.
pub async fn ping(pool: &PgPool) -> Result<(), sqlx::Error> {
    let query = sqlx::query("SELECT 1").execute(pool);
    match tokio::time::timeout(PING_TIMEOUT, query).await {
        Ok(result) => result.map(|_| ()),
        Err(_) => Err(sqlx::Error::Io(io::Error::new(
            io::ErrorKind::TimedOut,
            "no answer from the database in time",
        ))),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn ping_gives_up_on_a_server_that_accepts_and_never_answers() {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let url = format!("postgres://u@{}/db", listener.local_addr().unwrap());
        let pool = PgPool::connect_lazy(&url).unwrap();

        let started = std::time::Instant::now();
        let error = ping(&pool).await.expect_err("the server never answers");

        assert!(matches!(error, sqlx::Error::Io(ref e) if e.kind() == io::ErrorKind::TimedOut));
        assert!(started.elapsed() < PING_TIMEOUT + Duration::from_secs(1));
    }
}
