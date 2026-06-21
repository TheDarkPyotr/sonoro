//! Favorite (like) endpoints (`/api/favorites/*`, feature 005). Toggling a favorite is
//! proxied to the user's Jellyfin server so it syncs to all their clients (Principle VI);
//! authorization uses the server-side session (feature 001).

use axum::Json;
use axum::extract::Path;
use axum::http::StatusCode;
use tower_sessions::Session;

use crate::error::AppError;
use crate::jellyfin::JellyfinClient;
use crate::jellyfin::{favorites, library};
use crate::routes::playlists::{PlaylistTrack, playlist_track};
use crate::session::SessionData;

/// Upper bound on tracks returned for the "Liked Songs" view. Large enough for any realistic
/// favorites collection; keeps a single unbounded query from ballooning the response.
const FAVORITES_LIMIT: u32 = 1000;

async fn authed(session: &Session) -> Result<(SessionData, JellyfinClient), AppError> {
    let data = SessionData::load(session)
        .await?
        .ok_or(AppError::NoSession)?;
    let client = JellyfinClient::new(data.connection.base_url.clone());
    Ok((data, client))
}

/// `GET /api/favorites/tracks` — the user's liked tracks, backing the "Liked Songs" smart
/// playlist pinned in the sidebar. Each row carries album context + the favorite flag (reused
/// `playlist_track` mapper), so the page can render covers and an unlike control.
pub async fn list_tracks(session: Session) -> Result<Json<Vec<PlaylistTrack>>, AppError> {
    let (data, client) = authed(&session).await?;
    let result = library::list_favorite_tracks(
        &client,
        &data.device_id,
        &data.jellyfin_token,
        &data.jellyfin_user_id,
        FAVORITES_LIMIT,
    )
    .await?;
    Ok(Json(result.items.into_iter().map(playlist_track).collect()))
}

/// `POST /api/favorites/{id}` — mark a track (or item) a favorite (FR-006).
pub async fn add(session: Session, Path(id): Path<String>) -> Result<StatusCode, AppError> {
    let (data, client) = authed(&session).await?;
    favorites::set_favorite(
        &client,
        &data.device_id,
        &data.jellyfin_token,
        &data.jellyfin_user_id,
        &id,
    )
    .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `DELETE /api/favorites/{id}` — remove a favorite (FR-006).
pub async fn remove(session: Session, Path(id): Path<String>) -> Result<StatusCode, AppError> {
    let (data, client) = authed(&session).await?;
    favorites::unset_favorite(
        &client,
        &data.device_id,
        &data.jellyfin_token,
        &data.jellyfin_user_id,
        &id,
    )
    .await?;
    Ok(StatusCode::NO_CONTENT)
}
