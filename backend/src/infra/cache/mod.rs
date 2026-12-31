mod moka;
mod provider;

pub use provider::AppCacheProvider;

use std::net::IpAddr;
use std::sync::atomic::AtomicU32;
use std::sync::Arc;
use std::time::Duration;

use uuid::Uuid;

use moka::MokaStore;

use crate::shared::rbac::AccountStatus;
use crate::shared::types::{
    AttemptWindow, AuthChallenge, ClientIp, EmailFlow, OtpAttemptWindow, RefreshTokenId,
    RevealWindow,
};

/// Staleness bound on a suspension or role change made outside the admin
/// routes, which invalidate the entry themselves.
const ACCOUNT_STATUS_TTL: Duration = Duration::from_secs(8);

/// How long an email's failed OTP attempts are remembered, counted from the
/// first attempt. Long enough that requesting new codes never resets them.
const OTP_ATTEMPT_WINDOW: Duration = Duration::from_secs(24 * 60 * 60);

/// Fixed window over which admin password attempts are counted per email and
/// client, counted from the first attempt.
pub const ADMIN_LOGIN_WINDOW: Duration = Duration::from_secs(15 * 60);

/// Fixed window over which one client's emails are counted per [`EmailFlow`],
/// counted from the first one.
pub const EMAIL_SEND_WINDOW: Duration = Duration::from_secs(60 * 60);

/// Grace window for concurrent double-refresh (MH-36) — a cache hit means
/// the reuse is within the window, by construction of the TTL.
const REFRESH_REUSE_GRACE_WINDOW: Duration = Duration::from_secs(5);

// Entry ceilings, sized per cache from the key space each one can see within
// its TTL. They bound memory when the key space is attacker-influenced; moka
// evicts least-recently-used entries past the cap.

/// Distinct users authenticating within an 8s window.
const ACCOUNT_STATUS_MAX_ENTRIES: u64 = 10_000;

/// Concurrent refreshes within a 5s grace window — inherently small.
const REFRESH_REPLAY_MAX_ENTRIES: u64 = 10_000;

/// Pending OTP challenges and registration tickets; keyed by
/// caller-supplied email (or a server-generated ticket), so capped well
/// above expected signup volume rather than at it.
const AUTH_CHALLENGE_MAX_ENTRIES: u64 = 50_000;

/// Same key space as [`AUTH_CHALLENGE_MAX_ENTRIES`], over a shorter window.
const OTP_RATE_LIMIT_MAX_ENTRIES: u64 = 50_000;

/// Same key space as [`AUTH_CHALLENGE_MAX_ENTRIES`]; frequently targeted
/// emails are the entries moka keeps longest.
const OTP_ATTEMPT_MAX_ENTRIES: u64 = 50_000;

/// Distinct client IPs seen within one rate-limit window (MH-39).
const IP_RATE_LIMIT_MAX_ENTRIES: u64 = 100_000;

/// Distinct (email, client IP) pairs trying a password within one window.
const ADMIN_LOGIN_ATTEMPT_MAX_ENTRIES: u64 = 100_000;

/// Distinct (flow, client IP) pairs sending emails within one window.
const EMAIL_SEND_MAX_ENTRIES: u64 = 100_000;

/// Distinct signed-in users revealing a contact within one window (MH-69).
/// Keyed by authenticated user id, so bounded by the account count. Each entry
/// holds up to `CONTACT_REVEAL_MAX_PER_WINDOW` listing ids.
const CONTACT_REVEAL_RATE_LIMIT_MAX_ENTRIES: u64 = 100_000;

/// Engine choice, made once at startup by the caller (`main.rs`).
pub fn build_cache_provider() -> Arc<dyn AppCacheProvider<Uuid, AccountStatus>> {
    Arc::new(MokaStore::new(
        ACCOUNT_STATUS_TTL,
        ACCOUNT_STATUS_MAX_ENTRIES,
    ))
}

/// Keyed by the just-revoked row's id, valued with the raw new
/// refresh-token string — only recoverable here, since only its hash is
/// persisted to `refresh_tokens`.
pub fn build_refresh_replay_cache() -> Arc<dyn AppCacheProvider<RefreshTokenId, String>> {
    Arc::new(MokaStore::new(
        REFRESH_REUSE_GRACE_WINDOW,
        REFRESH_REPLAY_MAX_ENTRIES,
    ))
}

/// Auth challenge cache: OTP codes keyed by email, registration tickets
/// keyed by ticket. One store, one TTL (`ttl` is config-driven rather than a
/// fixed const like the two builders above) — the key namespaces in
/// `shared::types` keep the two apart.
pub fn build_auth_challenge_cache(
    ttl: Duration,
) -> Arc<dyn AppCacheProvider<String, AuthChallenge>> {
    Arc::new(MokaStore::new(ttl, AUTH_CHALLENGE_MAX_ENTRIES))
}

/// OTP request rate-limit cache, keyed by email — kept separate from
/// [`build_auth_challenge_cache`] so a rate-limit hit never clobbers a
/// still-valid pending code. Only key presence within `ttl` matters; the value carries
/// no information.
pub fn build_otp_rate_limit_cache(ttl: Duration) -> Arc<dyn AppCacheProvider<String, ()>> {
    Arc::new(MokaStore::new(ttl, OTP_RATE_LIMIT_MAX_ENTRIES))
}

/// Per-email OTP attempt windows, kept for [`OTP_ATTEMPT_WINDOW`]. Separate
/// from [`build_otp_rate_limit_cache`], which `/contact/messages` also uses
/// with its fixed cooldown.
pub fn build_otp_attempt_cache() -> Arc<dyn AppCacheProvider<String, Arc<OtpAttemptWindow>>> {
    Arc::new(MokaStore::new(OTP_ATTEMPT_WINDOW, OTP_ATTEMPT_MAX_ENTRIES))
}

/// Generic per-IP request counters (MH-39) — kept separate from
/// [`build_otp_rate_limit_cache`], which is the OTP business rule keyed by
/// email. The value is a shared atomic so concurrent requests increment the
/// same counter without a read-modify-write round-trip through the cache.
pub fn build_ip_rate_limit_cache(
    window: Duration,
) -> Arc<dyn AppCacheProvider<IpAddr, Arc<AtomicU32>>> {
    Arc::new(MokaStore::new(window, IP_RATE_LIMIT_MAX_ENTRIES))
}

/// Admin password attempt windows keyed by (normalized email, client IP), kept
/// for [`ADMIN_LOGIN_WINDOW`].
pub fn build_admin_login_attempt_cache(
) -> Arc<dyn AppCacheProvider<(String, ClientIp), Arc<AttemptWindow>>> {
    Arc::new(MokaStore::new(
        ADMIN_LOGIN_WINDOW,
        ADMIN_LOGIN_ATTEMPT_MAX_ENTRIES,
    ))
}

/// Per-client email send windows, kept for [`EMAIL_SEND_WINDOW`].
pub fn build_email_send_cache(
) -> Arc<dyn AppCacheProvider<(EmailFlow, ClientIp), Arc<AttemptWindow>>> {
    Arc::new(MokaStore::new(EMAIL_SEND_WINDOW, EMAIL_SEND_MAX_ENTRIES))
}

/// Counts one `flow` email for `client_ip`. Past `max_per_window` within
/// [`EMAIL_SEND_WINDOW`], returns the seconds left in the window.
pub async fn count_email_send(
    windows: &dyn AppCacheProvider<(EmailFlow, ClientIp), Arc<AttemptWindow>>,
    flow: EmailFlow,
    client_ip: ClientIp,
    max_per_window: u32,
) -> Result<(), u64> {
    let window = windows
        .get_or_insert((flow, client_ip), Arc::new(AttemptWindow::start()))
        .await;
    if window.reserve_attempt() > max_per_window {
        return Err(window.seconds_left(EMAIL_SEND_WINDOW));
    }
    Ok(())
}

/// Per-user owner contact reveal windows (MH-71), keyed by the caller's user
/// id. The TTL is the window length, so an entry expires when its window ends.
pub fn build_contact_reveal_rate_limit_cache(
    window: Duration,
) -> Arc<dyn AppCacheProvider<Uuid, Arc<RevealWindow>>> {
    Arc::new(MokaStore::new(
        window,
        CONTACT_REVEAL_RATE_LIMIT_MAX_ENTRIES,
    ))
}

/// Single point of entry for every in-memory cache the app keeps.
pub struct AppCache {
    account_status: Arc<dyn AppCacheProvider<Uuid, AccountStatus>>,
    refresh_replay: Arc<dyn AppCacheProvider<RefreshTokenId, String>>,
    auth_challenge: Arc<dyn AppCacheProvider<String, AuthChallenge>>,
    otp_rate_limit: Arc<dyn AppCacheProvider<String, ()>>,
    otp_attempts: Arc<dyn AppCacheProvider<String, Arc<OtpAttemptWindow>>>,
    ip_rate_limit: Arc<dyn AppCacheProvider<IpAddr, Arc<AtomicU32>>>,
    contact_reveal_rate_limit: Arc<dyn AppCacheProvider<Uuid, Arc<RevealWindow>>>,
    admin_login_attempts: Arc<dyn AppCacheProvider<(String, ClientIp), Arc<AttemptWindow>>>,
    email_sends: Arc<dyn AppCacheProvider<(EmailFlow, ClientIp), Arc<AttemptWindow>>>,
}

impl AppCache {
    // Each cache has its own type, so a misplaced argument fails to compile.
    #[allow(clippy::too_many_arguments)]
    pub fn new(
        account_status: Arc<dyn AppCacheProvider<Uuid, AccountStatus>>,
        refresh_replay: Arc<dyn AppCacheProvider<RefreshTokenId, String>>,
        auth_challenge: Arc<dyn AppCacheProvider<String, AuthChallenge>>,
        otp_rate_limit: Arc<dyn AppCacheProvider<String, ()>>,
        otp_attempts: Arc<dyn AppCacheProvider<String, Arc<OtpAttemptWindow>>>,
        ip_rate_limit: Arc<dyn AppCacheProvider<IpAddr, Arc<AtomicU32>>>,
        contact_reveal_rate_limit: Arc<dyn AppCacheProvider<Uuid, Arc<RevealWindow>>>,
        admin_login_attempts: Arc<dyn AppCacheProvider<(String, ClientIp), Arc<AttemptWindow>>>,
        email_sends: Arc<dyn AppCacheProvider<(EmailFlow, ClientIp), Arc<AttemptWindow>>>,
    ) -> Self {
        Self {
            account_status,
            refresh_replay,
            auth_challenge,
            otp_rate_limit,
            otp_attempts,
            ip_rate_limit,
            contact_reveal_rate_limit,
            admin_login_attempts,
            email_sends,
        }
    }

    /// Per-user `is_active` and `role`, rechecked by every authenticated request.
    pub fn account_status(&self) -> Arc<dyn AppCacheProvider<Uuid, AccountStatus>> {
        Arc::clone(&self.account_status)
    }

    pub fn refresh_replay(&self) -> Arc<dyn AppCacheProvider<RefreshTokenId, String>> {
        Arc::clone(&self.refresh_replay)
    }

    pub fn auth_challenge(&self) -> Arc<dyn AppCacheProvider<String, AuthChallenge>> {
        Arc::clone(&self.auth_challenge)
    }

    /// Per-email "requested recently" marker — key presence is the whole
    /// signal, so the value carries nothing.
    pub fn otp_rate_limit(&self) -> Arc<dyn AppCacheProvider<String, ()>> {
        Arc::clone(&self.otp_rate_limit)
    }

    /// Per-email OTP attempt windows.
    pub fn otp_attempts(&self) -> Arc<dyn AppCacheProvider<String, Arc<OtpAttemptWindow>>> {
        Arc::clone(&self.otp_attempts)
    }

    /// Per-IP request counters backing the generic rate-limit middleware.
    pub fn ip_rate_limit(&self) -> Arc<dyn AppCacheProvider<IpAddr, Arc<AtomicU32>>> {
        Arc::clone(&self.ip_rate_limit)
    }

    /// Per-user windows capping owner contact reveals.
    pub fn contact_reveal_rate_limit(&self) -> Arc<dyn AppCacheProvider<Uuid, Arc<RevealWindow>>> {
        Arc::clone(&self.contact_reveal_rate_limit)
    }

    /// Per-email, per-client windows capping admin password attempts.
    pub fn admin_login_attempts(
        &self,
    ) -> Arc<dyn AppCacheProvider<(String, ClientIp), Arc<AttemptWindow>>> {
        Arc::clone(&self.admin_login_attempts)
    }

    /// Per-client windows capping the emails each public flow sends.
    pub fn email_sends(
        &self,
    ) -> Arc<dyn AppCacheProvider<(EmailFlow, ClientIp), Arc<AttemptWindow>>> {
        Arc::clone(&self.email_sends)
    }
}

#[cfg(test)]
mod tests {
    use std::net::Ipv4Addr;

    use super::*;

    const CLIENT: ClientIp = ClientIp(IpAddr::V4(Ipv4Addr::new(203, 0, 113, 1)));
    const OTHER_CLIENT: ClientIp = ClientIp(IpAddr::V4(Ipv4Addr::new(203, 0, 113, 2)));

    #[tokio::test]
    async fn email_sends_are_capped_per_flow_and_client() {
        let windows = build_email_send_cache();
        let count = |flow, client| count_email_send(windows.as_ref(), flow, client, 2);

        assert!(count(EmailFlow::OtpRequest, CLIENT).await.is_ok());
        assert!(count(EmailFlow::OtpRequest, CLIENT).await.is_ok());
        let retry_after_seconds = count(EmailFlow::OtpRequest, CLIENT).await.unwrap_err();
        assert!((1..=EMAIL_SEND_WINDOW.as_secs()).contains(&retry_after_seconds));

        assert!(count(EmailFlow::ContactMessage, CLIENT).await.is_ok());
        assert!(count(EmailFlow::OtpRequest, OTHER_CLIENT).await.is_ok());
    }
}
