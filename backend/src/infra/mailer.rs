//! `Mailer` — single outbound SMTP transport for every later trigger point
//! (OTP codes, owner-request notifications). No business trigger is wired
//! here (MH-28); callers are added in later tickets (cf. TECHNICAL_SPEC_MVP.md §3bis.1).
//!
//! Best-effort policy is a hard constraint, not an implementation detail:
//! [`Mailer::send`] returns `()`, never `Result`, so a caller cannot
//! accidentally propagate an SMTP failure into a request-failing `?`. Send
//! failures are logged via `tracing::error!` and otherwise swallowed.

use std::time::Duration;

use lettre::message::header::ContentType;
use lettre::message::Mailbox;
use lettre::transport::smtp::authentication::Credentials;
use lettre::transport::smtp::client::{Tls, TlsParameters};
use lettre::transport::smtp::extension::ClientId;
use lettre::transport::smtp::AsyncSmtpTransport;
use lettre::{Address, AsyncTransport};
use lettre::{Message, Tokio1Executor};

use crate::config::{SmtpConfig, SmtpSecurity};
use crate::shared::pii::masked_email;

/// TCP connect timeout. lettre's async transport applies its `timeout` to
/// the connect step only, never to reading the relay's replies.
const SMTP_CONNECT_TIMEOUT: Duration = Duration::from_secs(10);

/// Bound on one whole send, replies included, so a relay that accepts the
/// connection and then stalls cannot hold a task and a socket forever.
const SMTP_SEND_TIMEOUT: Duration = Duration::from_secs(30);

/// Counter of email sends, labelled by `template` and `outcome`.
pub const EMAIL_SENDS_TOTAL: &str = "email_sends_total";

/// Result of one email send, as counted on [`EMAIL_SENDS_TOTAL`].
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EmailOutcome {
    /// The relay accepted the message.
    Sent,
    /// The message never reached the relay, or the relay refused it.
    Failed,
}

impl EmailOutcome {
    const ALL: [Self; 2] = [Self::Sent, Self::Failed];

    fn label(self) -> &'static str {
        match self {
            Self::Sent => "sent",
            Self::Failed => "failed",
        }
    }
}

/// Counts one send of `template` with the given outcome.
pub fn record_email_send(template: &'static str, outcome: EmailOutcome) {
    metrics::counter!(EMAIL_SENDS_TOTAL, "template" => template, "outcome" => outcome.label())
        .increment(1);
}

/// Creates every template and outcome pair at 0, so `increase()` sees the first failure.
pub fn register_email_send_counters(templates: &[&'static str]) {
    for &template in templates {
        for outcome in EmailOutcome::ALL {
            metrics::counter!(EMAIL_SENDS_TOTAL, "template" => template, "outcome" => outcome.label())
                .increment(0);
        }
    }
}

/// Errors that can occur while building the SMTP transport at startup.
///
/// Distinct from a send-time failure: an invalid `SMTP_HOST`/`SMTP_FROM`
/// must fail fast during boot (AppConfig-style), not silently at first send.
#[derive(Debug, thiserror::Error)]
pub enum MailerError {
    #[error("invalid SMTP_FROM address \"{0}\": {1}")]
    InvalidFrom(String, lettre::address::AddressError),
    #[error("cannot set up TLS for the SMTP connection: {0}")]
    TlsSetup(lettre::transport::smtp::Error),
}

/// Wraps an async SMTP client. Constructed once at boot and shared via
/// `AppState` behind an `Arc`, mirroring `infra::db::connect_db` and
/// `infra::storage::build_storage_provider`.
pub struct Mailer {
    transport: AsyncSmtpTransport<Tokio1Executor>,
    from: Mailbox,
}

// `AsyncSmtpTransport` has no `Debug` impl (it wraps a live connection pool),
// so this can't be derived. Only `from` is meaningful to display.
impl std::fmt::Debug for Mailer {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Mailer")
            .field("from", &self.from)
            .finish_non_exhaustive()
    }
}

impl Mailer {
    /// Builds the SMTP transport from the `SMTP_*` variables: plain SMTP to any relay,
    /// authenticated when credentials are set, encrypted according to `SMTP_SECURITY`.
    ///
    /// `builder_dangerous` is used instead of `relay()` / `starttls_relay()`, which
    /// each hard-wire one TLS mode; here both the mode and the port come from config.
    pub fn new(config: &SmtpConfig) -> Result<Self, MailerError> {
        let from_address: Address = config
            .from
            .parse()
            .map_err(|error| MailerError::InvalidFrom(config.from.clone(), error))?;

        let mut builder = AsyncSmtpTransport::<Tokio1Executor>::builder_dangerous(&config.host)
            .port(config.port)
            .hello_name(hello_name(&from_address))
            .timeout(Some(SMTP_CONNECT_TIMEOUT))
            .tls(tls_mode(config.security, &config.host)?);
        if let Some(credentials) = credentials(config) {
            builder = builder.credentials(credentials);
        }

        Ok(Self {
            transport: builder.build(),
            from: Mailbox::new(None, from_address),
        })
    }

    /// Sends in a background task, so the request never waits on the relay.
    /// An SMTP failure is logged and counted under `template`, never returned.
    /// `body` is an HTML document; without the HTML content type, clients show its tags as text.
    pub async fn send(&self, template: &'static str, to: Address, subject: &str, body: String) {
        let message = Message::builder()
            .from(self.from.clone())
            .to(Mailbox::new(None, to.clone()))
            .subject(subject)
            .header(ContentType::TEXT_HTML)
            .body(body);

        let message = match message {
            Ok(message) => message,
            Err(error) => {
                tracing::error!(error = %error, to = %masked_email(to.as_ref()), "mailer: failed to build message");
                record_email_send(template, EmailOutcome::Failed);
                return;
            }
        };

        let transport = self.transport.clone();
        tokio::spawn(async move {
            let outcome = match tokio::time::timeout(SMTP_SEND_TIMEOUT, transport.send(message))
                .await
            {
                Ok(Ok(_)) => EmailOutcome::Sent,
                Ok(Err(error)) => {
                    tracing::error!(error = %error, to = %masked_email(to.as_ref()), "mailer: SMTP send failed");
                    EmailOutcome::Failed
                }
                Err(_) => {
                    tracing::error!(
                        timeout_seconds = SMTP_SEND_TIMEOUT.as_secs(),
                        to = %masked_email(to.as_ref()),
                        "mailer: SMTP send timed out"
                    );
                    EmailOutcome::Failed
                }
            };
            record_email_send(template, outcome);
        });
    }
}

/// Maps `SMTP_SECURITY` to lettre's TLS mode. The relay's certificate is checked
/// against `host` when connecting, not here.
fn tls_mode(security: SmtpSecurity, host: &str) -> Result<Tls, MailerError> {
    let parameters = || TlsParameters::new(host.to_string()).map_err(MailerError::TlsSetup);
    Ok(match security {
        SmtpSecurity::None => Tls::None,
        SmtpSecurity::StartTls => Tls::Required(parameters()?),
        SmtpSecurity::Tls => Tls::Wrapper(parameters()?),
    })
}

/// EHLO name: the `SMTP_FROM` domain. Without lettre's `hostname` feature the
/// default is `[127.0.0.1]`, which some strict relays reject.
fn hello_name(from: &Address) -> ClientId {
    ClientId::Domain(from.domain().to_string())
}

/// Relay login, or `None` to send unauthenticated.
fn credentials(config: &SmtpConfig) -> Option<Credentials> {
    config.credentials.as_ref().map(|credentials| {
        Credentials::new(credentials.username.clone(), credentials.password.clone())
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::SmtpCredentials;

    fn test_config() -> SmtpConfig {
        SmtpConfig {
            host: "localhost".to_string(),
            port: 1025,
            security: SmtpSecurity::None,
            credentials: None,
            from: "noreply@myhouse.app".to_string(),
        }
    }

    #[test]
    fn every_template_and_outcome_starts_at_zero() {
        let recorder = metrics_exporter_prometheus::PrometheusBuilder::new().build_recorder();
        let handle = recorder.handle();
        metrics::with_local_recorder(&recorder, || {
            register_email_send_counters(&["otp", "welcome"]);
            record_email_send("otp", EmailOutcome::Failed);
        });
        let output = handle.render();
        for (template, outcome, count) in [
            ("otp", "sent", 0),
            ("otp", "failed", 1),
            ("welcome", "sent", 0),
            ("welcome", "failed", 0),
        ] {
            let line = format!(
                r#"email_sends_total{{template="{template}",outcome="{outcome}"}} {count}"#
            );
            assert!(output.contains(&line), "missing {line} in {output}");
        }
    }

    #[test]
    fn builds_successfully_with_valid_config() {
        let config = test_config();
        assert!(Mailer::new(&config).is_ok());
    }

    #[test]
    fn rejects_malformed_smtp_from() {
        let mut config = test_config();
        config.from = "not-an-email".to_string();
        let err = Mailer::new(&config).expect_err("should fail on malformed SMTP_FROM");
        assert!(matches!(err, MailerError::InvalidFrom(_, _)));
    }

    #[test]
    fn builds_with_credentials_and_each_security_mode() {
        let mut config = test_config();
        config.credentials = Some(SmtpCredentials {
            username: "mailer".to_string(),
            password: "s3cret".to_string(),
        });
        for security in [
            SmtpSecurity::None,
            SmtpSecurity::StartTls,
            SmtpSecurity::Tls,
        ] {
            config.security = security;
            assert!(Mailer::new(&config).is_ok(), "{security:?} should build");
        }
    }

    #[test]
    fn security_mode_selects_the_tls_mode() {
        let host = "smtp.example.com";
        assert!(matches!(tls_mode(SmtpSecurity::None, host), Ok(Tls::None)));
        assert!(matches!(
            tls_mode(SmtpSecurity::StartTls, host),
            Ok(Tls::Required(_))
        ));
        assert!(matches!(
            tls_mode(SmtpSecurity::Tls, host),
            Ok(Tls::Wrapper(_))
        ));
    }

    #[test]
    fn hello_name_uses_the_smtp_from_domain() {
        let from: Address = "noreply@myhouse.app".parse().unwrap();
        assert_eq!(
            hello_name(&from),
            ClientId::Domain("myhouse.app".to_string())
        );
    }

    #[test]
    fn sends_unauthenticated_without_credentials() {
        assert!(credentials(&test_config()).is_none());
    }

    #[test]
    fn authenticates_with_configured_credentials() {
        let mut config = test_config();
        config.credentials = Some(SmtpCredentials {
            username: "mailer".to_string(),
            password: "s3cret".to_string(),
        });
        assert_eq!(
            credentials(&config),
            Some(Credentials::new("mailer".to_string(), "s3cret".to_string()))
        );
    }
}
