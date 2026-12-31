use std::time::Duration;

use axum::extract::State;
use axum::{Extension, Json};
use uuid::Uuid;

use crate::app_state::AppState;
use crate::shared::errors::AppError;
use crate::shared::extractors::{AppJson, AppPath, AuthUser};
use crate::shared::rbac::Role;
use crate::shared::types::ClientIp;

use super::dto::{ContactMessageAck, ContactMessageDto, ContactMessageResponse, ContactResponse};
use super::service::{self, ContactMessageInput, RevealCap};

const CONTACT_ROLES: &[Role] = &[Role::Seeker, Role::Owner];

/// Phone numbers of a listing's owner, for a signed-in seeker or owner.
///
/// The listing must be publicly visible, available or not, and its owner
/// active. Otherwise the 404 is identical to the one for an unknown id. A
/// per-user cap limits the distinct listings revealed per window; revealing a
/// listing again within the window does not count.
#[utoipa::path(
    get,
    path = "/listings/{id}/contact",
    tag = "contact",
    params(("id" = Uuid, Path, description = "Listing id")),
    responses(
        (status = 200, description = "Owner phone numbers", body = ContactResponse),
        (status = 401, description = "Missing, malformed, invalid or expired access token, or suspended account"),
        (status = 403, description = "Caller is an admin"),
        (status = 404, description = "Listing not found, not publicly visible, or its owner is inactive"),
        (status = 429, description = "CONTACT_RATE_LIMITED: the caller reached the cap of distinct listings for the current window",
            headers(("Retry-After" = u64, description = "Seconds left in the current window"))),
    )
)]
pub async fn get_owner_contact(
    State(state): State<AppState>,
    user: AuthUser,
    AppPath(id): AppPath<Uuid>,
) -> Result<Json<ContactResponse>, AppError> {
    user.require_role(CONTACT_ROLES)?;

    let data = service::reveal_owner_contact(
        state.db(),
        state.cache().contact_reveal_rate_limit().as_ref(),
        RevealCap {
            max_per_window: state.config().rate_limit.contact_reveal_max_per_window,
            window: Duration::from_secs(state.config().rate_limit.contact_reveal_window_seconds),
        },
        user.user_id,
        id,
    )
    .await?;
    Ok(Json(ContactResponse { data }))
}

/// Emails a message from the Contact page to the platform administrator. Public.
#[utoipa::path(
    post,
    path = "/contact/messages",
    tag = "contact",
    request_body = ContactMessageDto,
    responses(
        (status = 200, description = "Message accepted for delivery", body = ContactMessageResponse),
        (status = 400, description = "Missing or over-long field, invalid email address, or message outside 10-2000 characters"),
        (status = 429, description = "This address already sent a message recently, or this client reached its message or request cap (`RATE_LIMITED`)"),
    )
)]
pub async fn post_message(
    State(state): State<AppState>,
    Extension(client_ip): Extension<ClientIp>,
    AppJson(payload): AppJson<ContactMessageDto>,
) -> Result<Json<ContactMessageResponse>, AppError> {
    service::send_contact_message(
        state.cache().otp_rate_limit().as_ref(),
        state.cache().email_sends().as_ref(),
        state.mailer(),
        &state.config().admin.notification_email,
        client_ip,
        state.config().rate_limit.contact_messages_per_ip_per_hour,
        ContactMessageInput {
            name: &payload.name,
            email: &payload.email,
            message: &payload.message,
        },
    )
    .await?;

    Ok(Json(ContactMessageResponse {
        data: ContactMessageAck {
            message: "Message sent".to_string(),
        },
    }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::shared::rbac::require_role;

    #[test]
    fn seekers_and_owners_pass_and_admins_are_forbidden() {
        assert!(require_role(Role::Seeker, CONTACT_ROLES).is_ok());
        assert!(require_role(Role::Owner, CONTACT_ROLES).is_ok());
        assert!(matches!(
            require_role(Role::Admin, CONTACT_ROLES),
            Err(AppError::Forbidden)
        ));
    }
}
