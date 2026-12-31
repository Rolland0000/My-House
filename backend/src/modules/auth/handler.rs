use crate::app_state::AppState;
use crate::shared::errors::AppError;
use crate::shared::extractors::{AppJson, AuthUser};
use crate::shared::session_cookie::{
    build_refresh_cookie, clear_refresh_cookie, REFRESH_TOKEN_COOKIE,
};
use crate::shared::types::ClientIp;
use axum::extract::State;
use axum::response::{IntoResponse, Response};
use axum::Extension;
use axum::Json;
use axum_extra::extract::cookie::CookieJar;

use super::dto::{
    AdminLoginDto, AdminLoginResponse, OtpRequestDto, OtpRequestMessageDto, OtpRequestResponse,
    OtpVerifyDto, OtpVerifyResponse, OtpVerifyTokenDto, RefreshResponse, RefreshTokenDto,
    RegisterDto, RegisterResponse, RegisterTokenDto,
};
use super::service;

/// Identical 200 response whether `payload.email` is registered or not —
/// the endpoint must never let a caller enumerate accounts.
#[utoipa::path(
    post,
    path = "/auth/otp/request",
    tag = "auth",
    request_body = OtpRequestDto,
    responses(
        (status = 200, description = "OTP code generated and emailed", body = OtpRequestResponse),
        (status = 422, description = "Not a valid ASCII email address (`VALIDATION_FAILED`)"),
        (status = 429, description = "Too many requests for this email, or from this client, within the rate-limit window (`OTP_RATE_LIMITED`, `Retry-After` header)"),
    )
)]
pub async fn otp_request(
    State(state): State<AppState>,
    Extension(client_ip): Extension<ClientIp>,
    AppJson(payload): AppJson<OtpRequestDto>,
) -> Result<Json<OtpRequestResponse>, AppError> {
    let config = state.config();
    service::otp_request(
        state.db(),
        state.cache().auth_challenge().as_ref(),
        state.cache().otp_rate_limit().as_ref(),
        state.cache().otp_attempts().as_ref(),
        state.cache().email_sends().as_ref(),
        state.mailer(),
        &service::OtpRequestConfig {
            otp_ttl_seconds: config.auth.otp_ttl_seconds,
            otp_rate_limit_seconds: config.auth.otp_rate_limit_seconds,
            otp_max_attempts: config.auth.otp_max_attempts,
            otp_requests_per_ip_per_hour: config.rate_limit.otp_requests_per_ip_per_hour,
        },
        client_ip,
        &payload.email,
    )
    .await?;

    Ok(Json(OtpRequestResponse {
        data: OtpRequestMessageDto {
            message: "OTP code sent".to_string(),
        },
    }))
}

/// Second half of the unified auth endpoint (seeker_auth_flow.mermaid §2):
/// verifies the code cached by `/auth/otp/request`. A known email gets its
/// session straight away; an unknown one gets a single-use registration
/// ticket — no account row and no cookie until `/auth/register` runs.
#[utoipa::path(
    post,
    path = "/auth/otp/verify",
    tag = "auth",
    request_body = OtpVerifyDto,
    responses(
        (status = 200, description = "OTP verified; session issued, or registration ticket returned for an unknown email", body = OtpVerifyResponse),
        (status = 401, description = "Invalid, expired, or attempt-exhausted OTP code (`OTP_INVALID`), or suspended account (`ACCOUNT_SUSPENDED`)"),
    )
)]
pub async fn otp_verify(
    State(state): State<AppState>,
    jar: CookieJar,
    AppJson(payload): AppJson<OtpVerifyDto>,
) -> Result<(CookieJar, Json<OtpVerifyResponse>), AppError> {
    let app_config = state.config();
    let cookie_domain = app_config.auth.cookie_domain.clone();
    let config = service::OtpVerifyConfig::new(
        state.jwt_secret().clone(),
        app_config.auth.jwt_access_ttl_seconds,
        app_config.auth.jwt_refresh_ttl_days,
        app_config.auth.otp_max_attempts,
    );
    let outcome = service::verify_otp(
        state.db(),
        state.cache().auth_challenge().as_ref(),
        &config,
        &payload.email,
        &payload.code,
    )
    .await?;

    let (jar, data) = match outcome {
        service::VerifyOutcome::Session {
            access_token,
            raw_refresh_token,
        } => (
            jar.add(build_refresh_cookie(
                raw_refresh_token,
                cookie_domain,
                config.jwt_refresh_ttl_days,
            )),
            OtpVerifyTokenDto {
                is_new_user: false,
                access_token: Some(access_token),
                registration_ticket: None,
            },
        ),
        service::VerifyOutcome::RegistrationRequired {
            registration_ticket,
        } => (
            jar,
            OtpVerifyTokenDto {
                is_new_user: true,
                access_token: None,
                registration_ticket: Some(registration_ticket),
            },
        ),
    };

    Ok((jar, Json(OtpVerifyResponse { data })))
}

/// Creates the account in one transaction from the ticket handed out by
/// `/auth/otp/verify`, and opens the session.
#[utoipa::path(
    post,
    path = "/auth/register",
    tag = "auth",
    request_body = RegisterDto,
    responses(
        (status = 200, description = "Account created; session issued", body = RegisterResponse),
        (status = 400, description = "Missing `phone`, or missing or over-long last_name"),
        (status = 422, description = "`phone` is blank or not a Cameroon number (`VALIDATION_FAILED`)"),
        (status = 401, description = "Unknown, expired, or already-used registration ticket"),
        (status = 409, description = "An account already exists for this email"),
    )
)]
pub async fn register(
    State(state): State<AppState>,
    jar: CookieJar,
    AppJson(payload): AppJson<RegisterDto>,
) -> Result<(CookieJar, Json<RegisterResponse>), AppError> {
    let app_config = state.config();
    let cookie_domain = app_config.auth.cookie_domain.clone();
    let config = service::SessionConfig::new(
        state.jwt_secret().clone(),
        app_config.auth.jwt_access_ttl_seconds,
        app_config.auth.jwt_refresh_ttl_days,
    );
    let outcome = service::register(
        state.db(),
        state.cache().auth_challenge().as_ref(),
        state.mailer(),
        &config,
        service::RegisterInput {
            registration_ticket: &payload.registration_ticket,
            first_name: payload.first_name.as_deref(),
            last_name: &payload.last_name,
            phone: &payload.phone,
        },
    )
    .await?;

    Ok((
        jar.add(build_refresh_cookie(
            outcome.raw_refresh_token,
            cookie_domain,
            config.jwt_refresh_ttl_days,
        )),
        Json(RegisterResponse {
            data: RegisterTokenDto {
                access_token: outcome.access_token,
            },
        }),
    ))
}

#[utoipa::path(
    post,
    path = "/auth/refresh",
    tag = "auth",
    responses(
        (status = 200, description = "New access token issued; refresh cookie rotated", body = RefreshResponse),
        (status = 401, description = "Missing, unknown, expired, or reused refresh token (`UNAUTHORIZED`), or suspended account (`ACCOUNT_SUSPENDED`, cookie cleared)"),
    )
)]
pub async fn refresh(State(state): State<AppState>, jar: CookieJar) -> Result<Response, AppError> {
    let raw_token = jar
        .get(REFRESH_TOKEN_COOKIE)
        .map(|c| c.value().to_string())
        .ok_or(AppError::RefreshTokenInvalid)?;

    let app_config = state.config();
    let cookie_domain = app_config.auth.cookie_domain.clone();
    let config = service::SessionConfig::new(
        state.jwt_secret().clone(),
        app_config.auth.jwt_access_ttl_seconds,
        app_config.auth.jwt_refresh_ttl_days,
    );
    let outcome = match service::refresh(
        state.db(),
        state.cache().refresh_replay().as_ref(),
        &config,
        &raw_token,
    )
    .await
    {
        Ok(outcome) => outcome,
        // Clearing the cookie stops later page loads from retrying a refused refresh.
        Err(AppError::AccountSuspended) => {
            let jar = jar.remove(clear_refresh_cookie(cookie_domain));
            return Ok((jar, AppError::AccountSuspended).into_response());
        }
        Err(error) => return Err(error),
    };

    Ok((
        jar.add(build_refresh_cookie(
            outcome.raw_refresh_token,
            cookie_domain,
            config.jwt_refresh_ttl_days,
        )),
        Json(RefreshResponse {
            data: RefreshTokenDto {
                access_token: outcome.access_token,
            },
        }),
    )
        .into_response())
}

/// The access token itself keeps authenticating requests until its own
/// (max 15 min) expiry — MH-35's stateless JWTs can't be invalidated early.
/// Logout only guarantees the session can't be *refreshed* again.
#[utoipa::path(
    post,
    path = "/auth/logout",
    tag = "auth",
    responses(
        (status = 200, description = "Current refresh token revoked; cookie cleared"),
        (status = 401, description = "Missing or invalid access token"),
    )
)]
pub async fn logout(
    State(state): State<AppState>,
    _user: AuthUser,
    jar: CookieJar,
) -> Result<CookieJar, AppError> {
    if let Some(raw_token) = jar.get(REFRESH_TOKEN_COOKIE).map(|c| c.value().to_string()) {
        service::logout(state.db(), &raw_token).await?;
    }

    let cookie_domain = state.config().auth.cookie_domain.clone();
    Ok(jar.remove(clear_refresh_cookie(cookie_domain)))
}

/// Password sign-in for the admin account — the only way to open an admin
/// session. Opens the same rotating refresh session as the OTP flow.
#[utoipa::path(
    post,
    path = "/admin/auth/login",
    tag = "auth",
    request_body = AdminLoginDto,
    responses(
        (status = 200, description = "Admin session issued; refresh cookie set", body = AdminLoginResponse),
        (status = 401, description = "Wrong email or password (`INVALID_CREDENTIALS`), or suspended account (`ACCOUNT_SUSPENDED`)"),
        (status = 429, description = "Too many attempts for this email from this client (`ADMIN_LOGIN_LOCKED`, `Retry-After` header)"),
    )
)]
pub async fn admin_login(
    State(state): State<AppState>,
    Extension(client_ip): Extension<ClientIp>,
    jar: CookieJar,
    AppJson(payload): AppJson<AdminLoginDto>,
) -> Result<(CookieJar, Json<AdminLoginResponse>), AppError> {
    let app_config = state.config();
    let cookie_domain = app_config.auth.cookie_domain.clone();
    let config = service::SessionConfig::new(
        state.jwt_secret().clone(),
        app_config.auth.jwt_access_ttl_seconds,
        app_config.auth.jwt_refresh_ttl_days,
    );
    let outcome = service::admin_login(
        state.db(),
        &config,
        state.cache().admin_login_attempts().as_ref(),
        client_ip,
        &payload.email,
        &payload.password,
    )
    .await?;

    Ok((
        jar.add(build_refresh_cookie(
            outcome.raw_refresh_token,
            cookie_domain,
            config.jwt_refresh_ttl_days,
        )),
        Json(AdminLoginResponse {
            data: RefreshTokenDto {
                access_token: outcome.access_token,
            },
        }),
    ))
}
