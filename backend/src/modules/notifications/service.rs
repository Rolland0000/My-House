//! Rendering entry point for the five MVP email templates
//! (TECHNICAL_SPEC_MVP.md §3bis.2). No business trigger is wired here — auth
//! (EP-05) and users/owner_requests (EP-07) call [`render`] once they exist.
//!
//! Rendering failure (e.g. a template referencing a missing field) is a
//! compile-time impossibility with Askama for the fields that exist, but a
//! render call can still fail at runtime (`fmt::Write` errors); such a
//! failure surfaces as [`AppError::TemplateRender`], consistent with the
//! best-effort SMTP policy from MH-28 — the caller decides whether to log
//! and continue or fail the request, `render` itself never sends anything.

use askama::Template;
use lettre::Address;

use crate::infra::mailer::{record_email_send, EmailOutcome, Mailer};
use crate::shared::errors::AppError;
use crate::shared::pii::masked_email;

const OTP_TEMPLATE: &str = "otp";
const WELCOME_TEMPLATE: &str = "welcome";
const OWNER_REQUEST_RECEIVED_TEMPLATE: &str = "owner_request_received";
const OWNER_REQUEST_APPROVED_TEMPLATE: &str = "owner_request_approved";
const OWNER_REQUEST_REJECTED_TEMPLATE: &str = "owner_request_rejected";
const CONTACT_MESSAGE_TEMPLATE: &str = "contact_message";

/// `template` label of every email this module sends.
pub const EMAIL_TEMPLATES: [&str; 6] = [
    OTP_TEMPLATE,
    WELCOME_TEMPLATE,
    OWNER_REQUEST_RECEIVED_TEMPLATE,
    OWNER_REQUEST_APPROVED_TEMPLATE,
    OWNER_REQUEST_REJECTED_TEMPLATE,
    CONTACT_MESSAGE_TEMPLATE,
];

/// Context for `otp.html` — OTP code delivery.
#[derive(Template)]
#[template(path = "otp.html")]
struct OtpTemplate<'a> {
    otp_code: &'a str,
    ttl_minutes: u64,
}

/// Context for `welcome.html` — sent after first successful OTP verification.
#[derive(Template)]
#[template(path = "welcome.html")]
struct WelcomeTemplate<'a> {
    user_name: &'a str,
}

/// Context for `owner_request_received.html` — sent to the fixed admin
/// recipient (`ADMIN_NOTIFICATION_EMAIL`), never resolved via a `users` query.
#[derive(Template)]
#[template(path = "owner_request_received.html")]
struct OwnerRequestReceivedTemplate<'a> {
    requester_name: &'a str,
    requester_email: &'a str,
}

/// Context for `owner_request_approved.html`.
#[derive(Template)]
#[template(path = "owner_request_approved.html")]
struct OwnerRequestApprovedTemplate<'a> {
    user_name: &'a str,
}

/// Context for `owner_request_rejected.html`. `None` falls back to the
/// template's own default line.
#[derive(Template)]
#[template(path = "owner_request_rejected.html")]
struct OwnerRequestRejectedTemplate<'a> {
    user_name: &'a str,
    reason: Option<&'a str>,
}

/// Context for `contact_message.html` — a Contact-page message, sent to the
/// fixed admin recipient. The sender's text is HTML-escaped by Askama.
#[derive(Template)]
#[template(path = "contact_message.html")]
struct ContactMessageTemplate<'a> {
    sender_name: &'a str,
    sender_email: &'a str,
    message: &'a str,
}

/// One of the five MVP notification templates, carrying the context data it
/// needs to render. This is the "template identifier + context variables"
/// entry point required by MH-29 — matching on this enum, not a raw string
/// identifier, so an unknown template name is a compile error, not a
/// runtime `AppError`.
pub enum NotificationTemplate<'a> {
    Otp {
        otp_code: &'a str,
        ttl_minutes: u64,
    },
    Welcome {
        user_name: &'a str,
    },
    OwnerRequestReceived {
        requester_name: &'a str,
        requester_email: &'a str,
    },
    OwnerRequestApproved {
        user_name: &'a str,
    },
    OwnerRequestRejected {
        user_name: &'a str,
        reason: Option<&'a str>,
    },
    ContactMessage {
        sender_name: &'a str,
        sender_email: &'a str,
        message: &'a str,
    },
}

/// Renders `template` to an HTML string.
///
/// Never sends an email — callers pass the result to `Mailer::send`
/// (`infra::mailer`) themselves, so a rendering failure and a send failure
/// stay independently observable in logs.
pub fn render(template: NotificationTemplate<'_>) -> Result<String, AppError> {
    let rendered = match template {
        NotificationTemplate::Otp {
            otp_code,
            ttl_minutes,
        } => OtpTemplate {
            otp_code,
            ttl_minutes,
        }
        .render(),
        NotificationTemplate::Welcome { user_name } => WelcomeTemplate { user_name }.render(),
        NotificationTemplate::OwnerRequestReceived {
            requester_name,
            requester_email,
        } => OwnerRequestReceivedTemplate {
            requester_name,
            requester_email,
        }
        .render(),
        NotificationTemplate::OwnerRequestApproved { user_name } => {
            OwnerRequestApprovedTemplate { user_name }.render()
        }
        NotificationTemplate::OwnerRequestRejected { user_name, reason } => {
            OwnerRequestRejectedTemplate { user_name, reason }.render()
        }
        NotificationTemplate::ContactMessage {
            sender_name,
            sender_email,
            message,
        } => ContactMessageTemplate {
            sender_name,
            sender_email,
            message,
        }
        .render(),
    };

    rendered.map_err(|error| {
        tracing::error!(error = %error, "notifications: template render failed");
        AppError::TemplateRender(error.to_string())
    })
}

/// Renders and sends the OTP login-code email. Best-effort like every
/// `Mailer::send` call: a malformed `to` address or a render failure is
/// logged and swallowed rather than propagated, so it can never fail the
/// request that triggered it.
pub async fn send_otp_email(mailer: &Mailer, to: &str, otp_code: &str, ttl_minutes: u64) {
    let body = match render(NotificationTemplate::Otp {
        otp_code,
        ttl_minutes,
    }) {
        Ok(body) => body,
        Err(error) => {
            tracing::error!(error = %error, to = %masked_email(to), "notifications: failed to render OTP email");
            record_email_send(OTP_TEMPLATE, EmailOutcome::Failed);
            return;
        }
    };

    let address: Address = match to.parse() {
        Ok(address) => address,
        Err(error) => {
            tracing::error!(error = %error, to = %masked_email(to), "notifications: invalid OTP recipient address");
            record_email_send(OTP_TEMPLATE, EmailOutcome::Failed);
            return;
        }
    };

    mailer
        .send(
            OTP_TEMPLATE,
            address,
            "Votre code de connexion MyHouse",
            body,
        )
        .await;
}

/// Renders and sends the welcome email, triggered once by a brand-new
/// account's first successful OTP verification. Best-effort like
/// [`send_otp_email`]: a render or delivery failure is logged and
/// swallowed, never propagated to the caller.
pub async fn send_welcome_email(mailer: &Mailer, to: &str, user_name: &str) {
    let body = match render(NotificationTemplate::Welcome { user_name }) {
        Ok(body) => body,
        Err(error) => {
            tracing::error!(error = %error, to = %masked_email(to), "notifications: failed to render welcome email");
            record_email_send(WELCOME_TEMPLATE, EmailOutcome::Failed);
            return;
        }
    };

    let address: Address = match to.parse() {
        Ok(address) => address,
        Err(error) => {
            tracing::error!(error = %error, to = %masked_email(to), "notifications: invalid welcome recipient address");
            record_email_send(WELCOME_TEMPLATE, EmailOutcome::Failed);
            return;
        }
    };

    mailer
        .send(WELCOME_TEMPLATE, address, "Bienvenue sur MyHouse", body)
        .await;
}

/// Renders and sends the admin notification for a new owner request. Fixed
/// recipient (`admin_email`), never the requester — best-effort like every
/// other send in this module: a render or delivery failure is logged and
/// swallowed, never propagated.
pub async fn send_owner_request_received_email(
    mailer: &Mailer,
    requester_name: &str,
    requester_email: &str,
    admin_email: &str,
) {
    let body = match render(NotificationTemplate::OwnerRequestReceived {
        requester_name,
        requester_email,
    }) {
        Ok(body) => body,
        Err(error) => {
            tracing::error!(error = %error, "notifications: failed to render owner_request_received email");
            record_email_send(OWNER_REQUEST_RECEIVED_TEMPLATE, EmailOutcome::Failed);
            return;
        }
    };

    let address: Address = match admin_email.parse() {
        Ok(address) => address,
        Err(error) => {
            tracing::error!(error = %error, admin_email = %masked_email(admin_email), "notifications: invalid admin recipient address");
            record_email_send(OWNER_REQUEST_RECEIVED_TEMPLATE, EmailOutcome::Failed);
            return;
        }
    };

    mailer
        .send(
            OWNER_REQUEST_RECEIVED_TEMPLATE,
            address,
            "Nouvelle demande de statut propriétaire",
            body,
        )
        .await;
}

/// Renders and sends the approval email, once the admin decision has been
/// committed — best-effort like every other send in this module.
pub async fn send_owner_request_approved_email(mailer: &Mailer, to: &str, user_name: &str) {
    let body = match render(NotificationTemplate::OwnerRequestApproved { user_name }) {
        Ok(body) => body,
        Err(error) => {
            tracing::error!(error = %error, to = %masked_email(to), "notifications: failed to render owner_request_approved email");
            record_email_send(OWNER_REQUEST_APPROVED_TEMPLATE, EmailOutcome::Failed);
            return;
        }
    };

    let address: Address = match to.parse() {
        Ok(address) => address,
        Err(error) => {
            tracing::error!(error = %error, to = %masked_email(to), "notifications: invalid owner_request_approved recipient address");
            record_email_send(OWNER_REQUEST_APPROVED_TEMPLATE, EmailOutcome::Failed);
            return;
        }
    };

    mailer
        .send(
            OWNER_REQUEST_APPROVED_TEMPLATE,
            address,
            "Votre demande propriétaire a été approuvée",
            body,
        )
        .await;
}

/// Renders and sends the rejection email, once the admin decision has been
/// committed — best-effort like every other send in this module.
pub async fn send_owner_request_rejected_email(
    mailer: &Mailer,
    to: &str,
    user_name: &str,
    reason: Option<&str>,
) {
    let body = match render(NotificationTemplate::OwnerRequestRejected { user_name, reason }) {
        Ok(body) => body,
        Err(error) => {
            tracing::error!(error = %error, to = %masked_email(to), "notifications: failed to render owner_request_rejected email");
            record_email_send(OWNER_REQUEST_REJECTED_TEMPLATE, EmailOutcome::Failed);
            return;
        }
    };

    let address: Address = match to.parse() {
        Ok(address) => address,
        Err(error) => {
            tracing::error!(error = %error, to = %masked_email(to), "notifications: invalid owner_request_rejected recipient address");
            record_email_send(OWNER_REQUEST_REJECTED_TEMPLATE, EmailOutcome::Failed);
            return;
        }
    };

    mailer
        .send(
            OWNER_REQUEST_REJECTED_TEMPLATE,
            address,
            "Votre demande propriétaire n'a pas été retenue",
            body,
        )
        .await;
}

/// Sends a Contact-page message to the fixed admin recipient. Best-effort like
/// every other send here: a render or delivery failure is logged and swallowed.
pub async fn send_contact_message_email(
    mailer: &Mailer,
    sender_name: &str,
    sender_email: &str,
    message: &str,
    admin_email: &str,
) {
    let body = match render(NotificationTemplate::ContactMessage {
        sender_name,
        sender_email,
        message,
    }) {
        Ok(body) => body,
        Err(error) => {
            tracing::error!(error = %error, "notifications: failed to render contact_message email");
            record_email_send(CONTACT_MESSAGE_TEMPLATE, EmailOutcome::Failed);
            return;
        }
    };

    let address: Address = match admin_email.parse() {
        Ok(address) => address,
        Err(error) => {
            tracing::error!(error = %error, admin_email = %masked_email(admin_email), "notifications: invalid admin recipient address");
            record_email_send(CONTACT_MESSAGE_TEMPLATE, EmailOutcome::Failed);
            return;
        }
    };

    mailer
        .send(
            CONTACT_MESSAGE_TEMPLATE,
            address,
            "Nouveau message de contact",
            body,
        )
        .await;
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn email_template_labels_are_unique_and_name_a_template_file() {
        let templates_dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("src/modules/notifications/templates");
        let unique: std::collections::HashSet<_> = EMAIL_TEMPLATES.iter().collect();
        assert_eq!(unique.len(), EMAIL_TEMPLATES.len());
        for label in EMAIL_TEMPLATES {
            assert!(
                templates_dir.join(format!("{label}.html")).is_file(),
                "{label}"
            );
        }
    }

    #[test]
    fn renders_otp_template_with_sample_context() {
        let html = render(NotificationTemplate::Otp {
            otp_code: "123456",
            ttl_minutes: 10,
        })
        .expect("otp template should render");

        assert!(html.contains("123456"));
        assert!(html.contains("10"));
        assert!(
            html.contains("MY HOUSE"),
            "otp email should use the shared layout"
        );
    }

    #[test]
    fn renders_welcome_template_with_sample_context() {
        let html = render(NotificationTemplate::Welcome {
            user_name: "Awa Diop",
        })
        .expect("welcome template should render");

        assert!(html.contains("Awa Diop"));
    }

    #[test]
    fn renders_owner_request_received_template_with_sample_context() {
        let html = render(NotificationTemplate::OwnerRequestReceived {
            requester_name: "Kouadio Yao",
            requester_email: "kouadio@example.com",
        })
        .expect("owner_request_received template should render");

        assert!(html.contains("Kouadio Yao"));
        assert!(html.contains("kouadio@example.com"));
    }

    #[test]
    fn renders_owner_request_approved_template_with_sample_context() {
        let html = render(NotificationTemplate::OwnerRequestApproved {
            user_name: "Fatou Ndiaye",
        })
        .expect("owner_request_approved template should render");

        assert!(html.contains("Fatou Ndiaye"));
    }

    #[test]
    fn renders_owner_request_rejected_template_with_sample_context() {
        let html = render(NotificationTemplate::OwnerRequestRejected {
            user_name: "Moussa Traore",
            reason: Some("Documents illisibles"),
        })
        .expect("owner_request_rejected template should render");

        assert!(html.contains("Moussa Traore"));
        assert!(html.contains("Documents illisibles"));
    }

    #[test]
    fn renders_owner_request_rejected_template_without_a_reason() {
        let html = render(NotificationTemplate::OwnerRequestRejected {
            user_name: "Moussa Traore",
            reason: None,
        })
        .expect("owner_request_rejected template should render");

        assert!(html.contains("Moussa Traore"));
        assert!(!html.contains("Motif :"));
    }
}
