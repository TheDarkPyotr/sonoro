//! Jellyfin Playlists API calls (feature 004). The ONLY place playlist CRUD and
//! membership operations cross to Jellyfin (Constitution Principle VI); the frontend
//! reaches them only through `/api/playlists/*`. Playlists are scoped per user, so every
//! call carries the session's `user_id` alongside the auth header.

use serde::de::DeserializeOwned;
use serde_json::{Value, json};

use crate::error::AppError;
use crate::jellyfin::client::{JellyfinClient, transport_error};
use crate::jellyfin::models::{CreatePlaylistResult, QueryResult};

/// Send a prepared request and map the upstream status to `AppError`, mirroring the
/// library module's conventions: 404 → `NotFound`, 401/403 → `InvalidCredentials`
/// (so the session can be purged), other non-success → `Upstream`.
async fn send_mapped(
    req: reqwest::RequestBuilder,
    ctx: &str,
) -> Result<reqwest::Response, AppError> {
    let resp = req.send().await.map_err(transport_error)?;
    let status = resp.status();
    if status.is_success() {
        Ok(resp)
    } else if status == reqwest::StatusCode::NOT_FOUND {
        Err(AppError::NotFound)
    } else if status == reqwest::StatusCode::UNAUTHORIZED
        || status == reqwest::StatusCode::FORBIDDEN
    {
        Err(AppError::InvalidCredentials)
    } else {
        Err(AppError::Upstream(format!("{ctx}: {status}")))
    }
}

/// Authenticated GET that deserializes the JSON body into `T`.
async fn get_json<T: DeserializeOwned>(
    client: &JellyfinClient,
    device_id: &str,
    token: &str,
    path: &str,
    query: &[(&str, &str)],
    ctx: &str,
) -> Result<T, AppError> {
    let req = client
        .http()
        .get(client.url(path))
        .header(
            "Authorization",
            JellyfinClient::auth_header(device_id, Some(token)),
        )
        .query(query);
    send_mapped(req, ctx)
        .await?
        .json::<T>()
        .await
        .map_err(|e| AppError::Upstream(e.to_string()))
}

/// `GET /Users/{userId}/Items?IncludeItemTypes=Playlist` — the user's playlists, sorted by
/// name, with `ChildCount` for the track count (FR-001, research D1).
pub async fn list_playlists(
    client: &JellyfinClient,
    device_id: &str,
    token: &str,
    user_id: &str,
) -> Result<QueryResult, AppError> {
    get_json(
        client,
        device_id,
        token,
        "/Items",
        &[
            ("userId", user_id),
            ("IncludeItemTypes", "Playlist"),
            ("Recursive", "true"),
            ("SortBy", "SortName"),
            ("SortOrder", "Ascending"),
            ("Fields", "ChildCount"),
        ],
        "list_playlists",
    )
    .await
}

/// `GET /Playlists/{id}/Items` — a playlist's ordered entries. Each item carries a
/// `PlaylistItemId` (the entry's identity) plus album/runtime for display (FR-002/FR-003,
/// research D2).
pub async fn playlist_items(
    client: &JellyfinClient,
    device_id: &str,
    token: &str,
    user_id: &str,
    playlist_id: &str,
) -> Result<QueryResult, AppError> {
    get_json(
        client,
        device_id,
        token,
        &format!("/Playlists/{playlist_id}/Items"),
        &[("userId", user_id), ("Fields", "RunTimeTicks")],
        "playlist_items",
    )
    .await
}

/// `POST /Playlists` — create a playlist with `name` and initial `track_ids` (ordered).
/// Returns the new playlist's id (FR-006, research D3).
pub async fn create_playlist(
    client: &JellyfinClient,
    device_id: &str,
    token: &str,
    user_id: &str,
    name: &str,
    track_ids: &[String],
) -> Result<CreatePlaylistResult, AppError> {
    let body = json!({
        "Name": name,
        "Ids": track_ids,
        "UserId": user_id,
        "MediaType": "Audio",
    });
    let req = client
        .http()
        .post(client.url("/Playlists"))
        .header(
            "Authorization",
            JellyfinClient::auth_header(device_id, Some(token)),
        )
        .json(&body);
    send_mapped(req, "create_playlist")
        .await?
        .json::<CreatePlaylistResult>()
        .await
        .map_err(|e| AppError::Upstream(e.to_string()))
}

/// Rename and/or re-describe a playlist via read-modify-write on the item (research D5):
/// fetch the full item, set `Name`/`Overview`, and post it back to `POST /Items/{id}`. This
/// preserves all other fields and works uniformly across Jellyfin versions (FR-009).
pub async fn update_playlist(
    client: &JellyfinClient,
    device_id: &str,
    token: &str,
    user_id: &str,
    id: &str,
    name: Option<&str>,
    description: Option<&str>,
) -> Result<(), AppError> {
    let mut item: Value = get_json(
        client,
        device_id,
        token,
        &format!("/Items/{id}"),
        &[("userId", user_id)],
        "update_playlist:get",
    )
    .await?;

    if let Some(obj) = item.as_object_mut() {
        if let Some(n) = name {
            obj.insert("Name".into(), json!(n));
        }
        if let Some(d) = description {
            obj.insert("Overview".into(), json!(d));
        }
    }

    let req = client
        .http()
        .post(client.url(&format!("/Items/{id}")))
        .header(
            "Authorization",
            JellyfinClient::auth_header(device_id, Some(token)),
        )
        .json(&item);
    send_mapped(req, "update_playlist:post").await?;
    Ok(())
}

/// `DELETE /Items/{id}` — delete a playlist (FR-012, research D7).
pub async fn delete_playlist(
    client: &JellyfinClient,
    device_id: &str,
    token: &str,
    id: &str,
) -> Result<(), AppError> {
    let req = client
        .http()
        .delete(client.url(&format!("/Items/{id}")))
        .header(
            "Authorization",
            JellyfinClient::auth_header(device_id, Some(token)),
        );
    send_mapped(req, "delete_playlist").await?;
    Ok(())
}

/// `POST /Playlists/{id}/Items?ids=...` — append tracks in order (FR-007/FR-010, research D6).
pub async fn add_items(
    client: &JellyfinClient,
    device_id: &str,
    token: &str,
    user_id: &str,
    id: &str,
    track_ids: &[String],
) -> Result<(), AppError> {
    let ids = track_ids.join(",");
    let req = client
        .http()
        .post(client.url(&format!("/Playlists/{id}/Items")))
        .header(
            "Authorization",
            JellyfinClient::auth_header(device_id, Some(token)),
        )
        .query(&[("ids", ids.as_str()), ("userId", user_id)]);
    send_mapped(req, "add_items").await?;
    Ok(())
}

/// `DELETE /Playlists/{id}/Items?entryIds=...` — remove entries by their `PlaylistItemId`
/// so duplicates are addressed unambiguously (FR-010, research D6).
pub async fn remove_items(
    client: &JellyfinClient,
    device_id: &str,
    token: &str,
    id: &str,
    playlist_item_ids: &[String],
) -> Result<(), AppError> {
    let entry_ids = playlist_item_ids.join(",");
    let req = client
        .http()
        .delete(client.url(&format!("/Playlists/{id}/Items")))
        .header(
            "Authorization",
            JellyfinClient::auth_header(device_id, Some(token)),
        )
        .query(&[("entryIds", entry_ids.as_str())]);
    send_mapped(req, "remove_items").await?;
    Ok(())
}

/// `POST /Playlists/{id}/Items/{playlistItemId}/Move/{index}` — move an entry to a new
/// 0-based position (FR-011, research D6).
pub async fn move_item(
    client: &JellyfinClient,
    device_id: &str,
    token: &str,
    id: &str,
    playlist_item_id: &str,
    to_index: u32,
) -> Result<(), AppError> {
    let req = client
        .http()
        .post(client.url(&format!(
            "/Playlists/{id}/Items/{playlist_item_id}/Move/{to_index}"
        )))
        .header(
            "Authorization",
            JellyfinClient::auth_header(device_id, Some(token)),
        );
    send_mapped(req, "move_item").await?;
    Ok(())
}
