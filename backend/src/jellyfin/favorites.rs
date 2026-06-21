//! Jellyfin user-favorites calls (feature 005). The ONLY place favorite toggles cross to
//! Jellyfin (Constitution Principle VI); the frontend reaches them through `/api/favorites`.
//! Favorites are per-user, so each call carries the session `user_id` + auth header and the
//! change syncs to all of the user's clients.

use crate::error::AppError;
use crate::jellyfin::client::{JellyfinClient, transport_error};

/// Map an upstream favorite response: success → `Ok`, 404 → `NotFound`, 401/403 →
/// `InvalidCredentials`, else `Upstream`.
async fn send_mapped(req: reqwest::RequestBuilder, ctx: &str) -> Result<(), AppError> {
    let resp = req.send().await.map_err(transport_error)?;
    let status = resp.status();
    if status.is_success() {
        Ok(())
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

/// `POST /UserFavoriteItems/{itemId}?userId={userId}` — mark an item a favorite (research D1).
/// Jellyfin 10.10+ removed the legacy `/Users/{userId}/FavoriteItems/{itemId}` route; the
/// user is now passed as a query parameter.
pub async fn set_favorite(
    client: &JellyfinClient,
    device_id: &str,
    token: &str,
    user_id: &str,
    item_id: &str,
) -> Result<(), AppError> {
    let req = client
        .http()
        .post(client.url(&format!("/UserFavoriteItems/{item_id}")))
        .query(&[("userId", user_id)])
        .header(
            "Authorization",
            JellyfinClient::auth_header(device_id, Some(token)),
        );
    send_mapped(req, "set_favorite").await
}

/// `DELETE /UserFavoriteItems/{itemId}?userId={userId}` — remove a favorite.
pub async fn unset_favorite(
    client: &JellyfinClient,
    device_id: &str,
    token: &str,
    user_id: &str,
    item_id: &str,
) -> Result<(), AppError> {
    let req = client
        .http()
        .delete(client.url(&format!("/UserFavoriteItems/{item_id}")))
        .query(&[("userId", user_id)])
        .header(
            "Authorization",
            JellyfinClient::auth_header(device_id, Some(token)),
        );
    send_mapped(req, "unset_favorite").await
}
