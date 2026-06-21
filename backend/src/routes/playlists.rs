//! Playlist endpoints (`/api/playlists/*`, feature 004): list, read, create, rename/
//! describe, delete, and item add/remove/move. All playlist data flows through here so the
//! browser never contacts Jellyfin directly (Constitution Principle VI); authorization uses
//! the server-side session (feature 001), and playlists are scoped by the session user.

use axum::Json;
use axum::extract::Path;
use axum::http::StatusCode;
use serde::{Deserialize, Serialize};
use tower_sessions::Session;

use crate::error::AppError;
use crate::jellyfin::JellyfinClient;
use crate::jellyfin::models::BaseItem;
use crate::jellyfin::{library, playlists};
use crate::routes::library::Page;
use crate::session::SessionData;

const SEARCH_DEFAULT_LIMIT: u32 = 50;
const SEARCH_MAX_LIMIT: u32 = 200;

// ---- API DTOs (camelCase; contracts/openapi.yaml) -------------------------------

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlaylistSummary {
    pub id: String,
    pub name: String,
    pub track_count: Option<i32>,
    pub has_primary_image: bool,
    /// From Jellyfin `UserData.IsFavorite` (feature 006). Default false when absent.
    pub is_favorite: bool,
}

/// A track as shown inside a playlist or in editor search results (track + album fields).
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlaylistTrack {
    pub id: String,
    pub name: String,
    pub artist_name: String,
    /// Album-artist id for navigation (feature 007). From `AlbumArtists[0].Id`; None when absent.
    pub artist_id: Option<String>,
    pub album_id: Option<String>,
    pub album_name: Option<String>,
    pub duration_ms: Option<i64>,
    pub has_primary_image: bool,
    /// From Jellyfin `UserData.IsFavorite` (feature 006). Default false when absent.
    pub is_favorite: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlaylistItem {
    /// The entry's identity within the playlist — used to remove/move (not the track id).
    pub playlist_item_id: String,
    pub track: PlaylistTrack,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlaylistDetail {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub owner: Option<String>,
    pub track_count: usize,
    pub duration_ms: Option<i64>,
    pub has_primary_image: bool,
    pub items: Vec<PlaylistItem>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateResult {
    pub id: String,
}

// ---- BaseItem → DTO mappers -----------------------------------------------------

pub fn playlist_summary(item: BaseItem) -> PlaylistSummary {
    PlaylistSummary {
        has_primary_image: item.image_tags.primary.is_some(),
        track_count: item.child_count,
        is_favorite: item.user_data.as_ref().is_some_and(|u| u.is_favorite),
        id: item.id,
        name: item.name.unwrap_or_default(),
    }
}

/// Map a track `BaseItem` (from playlist items or search) to a `PlaylistTrack`.
pub fn playlist_track(item: BaseItem) -> PlaylistTrack {
    let is_favorite = item.user_data.as_ref().is_some_and(|u| u.is_favorite);
    let artist_name = item
        .artists
        .into_iter()
        .next()
        .filter(|s| !s.is_empty())
        .or_else(|| item.album_artists.first().map(|a| a.name.clone()))
        .unwrap_or_default();
    let artist_id = item.album_artists.first().map(|a| a.id.clone());
    PlaylistTrack {
        id: item.id,
        name: item.name.unwrap_or_default(),
        artist_name,
        artist_id,
        album_id: item.parent_id.or(item.album_id),
        album_name: item.album,
        // Jellyfin ticks are 100 ns units → milliseconds.
        duration_ms: item.run_time_ticks.map(|t| t / 10_000),
        has_primary_image: item.album_primary_image_tag.is_some(),
        is_favorite,
    }
}

fn playlist_item(item: BaseItem) -> PlaylistItem {
    // Each entry must have a PlaylistItemId; fall back to the track id only if upstream
    // omitted it (keeps the entry addressable rather than dropping it).
    let playlist_item_id = item
        .playlist_item_id
        .clone()
        .unwrap_or_else(|| item.id.clone());
    PlaylistItem {
        playlist_item_id,
        track: playlist_track(item),
    }
}

// ---- Shared plumbing ------------------------------------------------------------

async fn authed(session: &Session) -> Result<(SessionData, JellyfinClient), AppError> {
    let data = SessionData::load(session)
        .await?
        .ok_or(AppError::NoSession)?;
    let client = JellyfinClient::new(data.connection.base_url.clone());
    Ok((data, client))
}

// ---- Request bodies -------------------------------------------------------------

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateRequest {
    pub name: String,
    #[serde(default)]
    pub description: Option<String>,
    #[serde(default)]
    pub track_ids: Vec<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateRequest {
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default)]
    pub description: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AddItemsRequest {
    pub track_ids: Vec<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoveItemsRequest {
    pub playlist_item_ids: Vec<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MoveRequest {
    pub to_index: i64,
}

// ---- Handlers -------------------------------------------------------------------

/// `GET /api/playlists` — the user's playlists (FR-001).
pub async fn list(session: Session) -> Result<Json<Page<PlaylistSummary>>, AppError> {
    let (data, client) = authed(&session).await?;
    let result = playlists::list_playlists(
        &client,
        &data.device_id,
        &data.jellyfin_token,
        &data.jellyfin_user_id,
    )
    .await?;
    let items: Vec<PlaylistSummary> = result.items.into_iter().map(playlist_summary).collect();
    let total = result.total_record_count.max(items.len() as i64);
    Ok(Json(Page {
        items,
        total,
        offset: 0,
        limit: 0,
    }))
}

/// `GET /api/playlists/{id}` — playlist metadata + ordered items (FR-002, FR-003).
pub async fn get(
    session: Session,
    Path(id): Path<String>,
) -> Result<Json<PlaylistDetail>, AppError> {
    let (data, client) = authed(&session).await?;

    // Playlist's own metadata (name / overview / cover) — reuse the library item fetch.
    let meta = library::item(
        &client,
        &data.device_id,
        &data.jellyfin_token,
        &data.jellyfin_user_id,
        &id,
    )
    .await?;
    let name = meta.name.clone().unwrap_or_default();
    let description = meta.overview.clone();
    let has_primary_image = meta.image_tags.primary.is_some();

    let items_result = playlists::playlist_items(
        &client,
        &data.device_id,
        &data.jellyfin_token,
        &data.jellyfin_user_id,
        &id,
    )
    .await?;
    let items: Vec<PlaylistItem> = items_result.items.into_iter().map(playlist_item).collect();
    let duration_ms = items.iter().map(|i| i.track.duration_ms.unwrap_or(0)).sum();

    Ok(Json(PlaylistDetail {
        id,
        name,
        description,
        owner: Some(data.username.clone()),
        track_count: items.len(),
        duration_ms: Some(duration_ms),
        has_primary_image,
        items,
    }))
}

/// `POST /api/playlists` — create a playlist (FR-006, FR-008). Returns `201 {id}`.
pub async fn create(
    session: Session,
    Json(req): Json<CreateRequest>,
) -> Result<(StatusCode, Json<CreateResult>), AppError> {
    let (data, client) = authed(&session).await?;
    let name = req.name.trim();
    if name.is_empty() {
        return Err(AppError::InvalidRequest("Please enter a playlist name."));
    }
    let created = playlists::create_playlist(
        &client,
        &data.device_id,
        &data.jellyfin_token,
        &data.jellyfin_user_id,
        name,
        &req.track_ids,
    )
    .await?;

    // A description is applied as a follow-up update (research D3). Best-effort: the
    // playlist already exists, so a description failure shouldn't fail the create.
    if let Some(desc) = req.description.as_deref().filter(|d| !d.is_empty())
        && let Err(e) = playlists::update_playlist(
            &client,
            &data.device_id,
            &data.jellyfin_token,
            &data.jellyfin_user_id,
            &created.id,
            None,
            Some(desc),
        )
        .await
    {
        tracing::warn!(error = %e, "playlist created but setting description failed");
    }

    Ok((StatusCode::CREATED, Json(CreateResult { id: created.id })))
}

/// `PATCH /api/playlists/{id}` — rename and/or edit description (FR-009).
pub async fn update(
    session: Session,
    Path(id): Path<String>,
    Json(req): Json<UpdateRequest>,
) -> Result<StatusCode, AppError> {
    let (data, client) = authed(&session).await?;
    let name = req.name.as_deref().map(str::trim);
    if name.is_none() && req.description.is_none() {
        return Err(AppError::InvalidRequest(
            "Provide a name or description to update.",
        ));
    }
    if let Some(n) = name
        && n.is_empty()
    {
        return Err(AppError::InvalidRequest("Playlist name can't be empty."));
    }
    playlists::update_playlist(
        &client,
        &data.device_id,
        &data.jellyfin_token,
        &data.jellyfin_user_id,
        &id,
        name,
        req.description.as_deref(),
    )
    .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `DELETE /api/playlists/{id}` — delete a playlist (FR-012).
pub async fn delete(session: Session, Path(id): Path<String>) -> Result<StatusCode, AppError> {
    let (data, client) = authed(&session).await?;
    playlists::delete_playlist(&client, &data.device_id, &data.jellyfin_token, &id).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `POST /api/playlists/{id}/items` — append tracks (FR-007, FR-010).
pub async fn add_items(
    session: Session,
    Path(id): Path<String>,
    Json(req): Json<AddItemsRequest>,
) -> Result<StatusCode, AppError> {
    let (data, client) = authed(&session).await?;
    if req.track_ids.is_empty() {
        return Err(AppError::InvalidRequest("No tracks to add."));
    }
    playlists::add_items(
        &client,
        &data.device_id,
        &data.jellyfin_token,
        &data.jellyfin_user_id,
        &id,
        &req.track_ids,
    )
    .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `DELETE /api/playlists/{id}/items` — remove entries by PlaylistItemId (FR-010).
pub async fn remove_items(
    session: Session,
    Path(id): Path<String>,
    Json(req): Json<RemoveItemsRequest>,
) -> Result<StatusCode, AppError> {
    let (data, client) = authed(&session).await?;
    if req.playlist_item_ids.is_empty() {
        return Err(AppError::InvalidRequest("No entries to remove."));
    }
    playlists::remove_items(
        &client,
        &data.device_id,
        &data.jellyfin_token,
        &id,
        &req.playlist_item_ids,
    )
    .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `POST /api/playlists/{id}/items/{playlistItemId}/move` — reorder an entry (FR-011).
pub async fn move_item(
    session: Session,
    Path((id, playlist_item_id)): Path<(String, String)>,
    Json(req): Json<MoveRequest>,
) -> Result<StatusCode, AppError> {
    let (data, client) = authed(&session).await?;
    if req.to_index < 0 {
        return Err(AppError::InvalidRequest("Target position is out of range."));
    }
    playlists::move_item(
        &client,
        &data.device_id,
        &data.jellyfin_token,
        &id,
        &playlist_item_id,
        req.to_index as u32,
    )
    .await?;
    Ok(StatusCode::NO_CONTENT)
}

// ---- Track search (GET /api/library/tracks?q=) ----------------------------------

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchParams {
    pub q: String,
    #[serde(default)]
    pub limit: Option<u32>,
}

/// `GET /api/library/tracks?q=&limit=` — track search for the editor (FR-007, research D4).
pub async fn search_tracks(
    session: Session,
    axum::extract::Query(params): axum::extract::Query<SearchParams>,
) -> Result<Json<Page<PlaylistTrack>>, AppError> {
    let (data, client) = authed(&session).await?;
    let q = params.q.trim();
    if q.is_empty() {
        return Ok(Json(Page {
            items: vec![],
            total: 0,
            offset: 0,
            limit: 0,
        }));
    }
    let limit = params
        .limit
        .unwrap_or(SEARCH_DEFAULT_LIMIT)
        .clamp(1, SEARCH_MAX_LIMIT);
    let result = library::search_tracks(
        &client,
        &data.device_id,
        &data.jellyfin_token,
        &data.jellyfin_user_id,
        q,
        limit,
    )
    .await?;
    let items: Vec<PlaylistTrack> = result.items.into_iter().map(playlist_track).collect();
    let total = result.total_record_count.max(items.len() as i64);
    Ok(Json(Page {
        items,
        total,
        offset: 0,
        limit,
    }))
}
