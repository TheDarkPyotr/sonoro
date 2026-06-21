//! Authentication endpoints: sign in, resume session, sign out
//! (FR-003..FR-008). The browser receives only the `User` + `VerifiedServer`
//! projections — never the Jellyfin token.

use axum::Json;
use axum::http::StatusCode;
use serde::{Deserialize, Serialize};
use tower_sessions::Session;

use crate::error::AppError;
use crate::jellyfin::client::new_device_id;
use crate::jellyfin::{JellyfinClient, auth};
use crate::routes::server::{VerifiedServer, verify_address};
use crate::session::{ServerConnection, SessionData, pending_connection, session_error};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LoginRequest {
    /// Optional — reused from the just-verified server when omitted.
    #[serde(default)]
    pub address: Option<String>,
    #[serde(default)]
    pub username: String,
    #[serde(default)]
    pub password: String,
}

/// The only identity object returned to the browser (contracts/openapi.yaml `User`).
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UserDto {
    pub id: String,
    pub name: String,
    pub primary_image_tag: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionDto {
    pub user: UserDto,
    pub server: VerifiedServer,
}

/// `POST /api/auth/login` — authenticate to the verified server and establish a session.
pub async fn login(
    session: Session,
    Json(req): Json<LoginRequest>,
) -> Result<Json<SessionDto>, AppError> {
    if req.username.trim().is_empty() {
        return Err(AppError::MissingField("username"));
    }
    if req.password.is_empty() {
        return Err(AppError::MissingField("password"));
    }

    let connection = resolve_connection(&session, req.address.as_deref()).await?;

    let client = JellyfinClient::new(connection.base_url.clone());
    let device_id = new_device_id();
    let result =
        auth::authenticate(&client, &device_id, req.username.trim(), &req.password).await?;

    let data = SessionData {
        jellyfin_token: result.access_token,
        jellyfin_user_id: result.user.id.clone(),
        username: result.user.name.clone(),
        device_id,
        connection: connection.clone(),
    };
    // Rotate the session id on privilege change (login) to prevent fixation.
    session.cycle_id().await.map_err(session_error)?;
    data.store(&session).await?;

    Ok(Json(SessionDto {
        user: UserDto {
            id: result.user.id,
            name: result.user.name,
            primary_image_tag: result.user.primary_image_tag,
        },
        server: connection.into(),
    }))
}

/// `GET /api/auth/session` — return the current session if valid; used on app load (US2).
pub async fn session(session: Session) -> Result<Json<SessionDto>, AppError> {
    let data = SessionData::load(&session)
        .await?
        .ok_or(AppError::NoSession)?;
    let client = JellyfinClient::new(data.connection.base_url.clone());

    match auth::current_user(&client, &data.device_id, &data.jellyfin_token).await {
        Ok(user) => Ok(Json(SessionDto {
            user: UserDto {
                id: user.id,
                name: user.name,
                primary_image_tag: user.primary_image_tag,
            },
            server: data.connection.into(),
        })),
        // Jellyfin rejected the token: purge the record + clear the cookie, report no
        // session (FR-006).
        Err(AppError::InvalidCredentials) => {
            session.flush().await.map_err(session_error)?;
            Err(AppError::NoSession)
        }
        // Jellyfin merely unreachable: don't punish the user for a transient blip —
        // resume optimistically from the stored identity (SC-002).
        Err(_) => Ok(Json(SessionDto {
            user: UserDto {
                id: data.jellyfin_user_id,
                name: data.username,
                primary_image_tag: None,
            },
            server: data.connection.into(),
        })),
    }
}

/// `DELETE /api/auth/session` — sign out: revoke the Jellyfin token (best-effort),
/// destroy the session, and clear the cookie (FR-007, SC-005).
pub async fn logout(session: Session) -> Result<StatusCode, AppError> {
    let data = SessionData::load(&session)
        .await?
        .ok_or(AppError::NoSession)?;

    let client = JellyfinClient::new(data.connection.base_url.clone());
    if let Err(e) = auth::logout(&client, &data.device_id, &data.jellyfin_token).await {
        // Local teardown must complete even if revocation fails (SC-005).
        tracing::warn!(error = %e, "jellyfin token revocation failed; continuing local teardown");
    }

    // flush() clears the data, deletes the store record, and emits the cookie-removal
    // header so nothing remains on the device (SC-005).
    session.flush().await.map_err(session_error)?;
    Ok(StatusCode::NO_CONTENT)
}

/// Pick the server this login binds to: prefer one verified earlier in the session,
/// otherwise verify the supplied address now (contracts/openapi.yaml `LoginRequest`).
async fn resolve_connection(
    session: &Session,
    address: Option<&str>,
) -> Result<ServerConnection, AppError> {
    if let Some(conn) = pending_connection(session).await? {
        return Ok(conn);
    }
    match address {
        Some(a) if !a.trim().is_empty() => verify_address(a).await,
        _ => Err(AppError::MissingField("server address")),
    }
}
