//! Jellyfin authentication calls: sign in, validate, and revoke a token.

use serde_json::json;

use crate::error::AppError;
use crate::jellyfin::client::{JellyfinClient, transport_error};
use crate::jellyfin::models::{AuthResult, JellyfinUser};

/// `POST /Users/AuthenticateByName` — exchange username/password for an access token.
pub async fn authenticate(
    client: &JellyfinClient,
    device_id: &str,
    username: &str,
    password: &str,
) -> Result<AuthResult, AppError> {
    let resp = client
        .http()
        .post(client.url("/Users/AuthenticateByName"))
        .header(
            "Authorization",
            JellyfinClient::auth_header(device_id, None),
        )
        .json(&json!({ "Username": username, "Pw": password }))
        .send()
        .await
        .map_err(transport_error)?;

    match resp.status() {
        s if s.is_success() => resp
            .json::<AuthResult>()
            .await
            .map_err(|e| AppError::Upstream(e.to_string())),
        reqwest::StatusCode::UNAUTHORIZED | reqwest::StatusCode::FORBIDDEN => {
            Err(AppError::InvalidCredentials)
        }
        other => Err(AppError::Upstream(format!("authenticate: {other}"))),
    }
}

/// `GET /Users/Me` — validate a token and fetch the current user. A Jellyfin `401`/`403`
/// here means the token was revoked/expired (mapped to `InvalidCredentials` so the caller
/// can purge the session per FR-006).
pub async fn current_user(
    client: &JellyfinClient,
    device_id: &str,
    token: &str,
) -> Result<JellyfinUser, AppError> {
    let resp = client
        .http()
        .get(client.url("/Users/Me"))
        .header(
            "Authorization",
            JellyfinClient::auth_header(device_id, Some(token)),
        )
        .send()
        .await
        .map_err(transport_error)?;

    match resp.status() {
        s if s.is_success() => resp
            .json::<JellyfinUser>()
            .await
            .map_err(|e| AppError::Upstream(e.to_string())),
        reqwest::StatusCode::UNAUTHORIZED | reqwest::StatusCode::FORBIDDEN => {
            Err(AppError::InvalidCredentials)
        }
        other => Err(AppError::Upstream(format!("current_user: {other}"))),
    }
}

/// `POST /Sessions/Logout` — revoke the access token server-side. Best-effort: the caller
/// completes local teardown even if this fails (FR-007, SC-005).
pub async fn logout(client: &JellyfinClient, device_id: &str, token: &str) -> Result<(), AppError> {
    let resp = client
        .http()
        .post(client.url("/Sessions/Logout"))
        .header(
            "Authorization",
            JellyfinClient::auth_header(device_id, Some(token)),
        )
        .send()
        .await
        .map_err(transport_error)?;

    if resp.status().is_success() {
        Ok(())
    } else {
        Err(AppError::Upstream(format!("logout: {}", resp.status())))
    }
}
