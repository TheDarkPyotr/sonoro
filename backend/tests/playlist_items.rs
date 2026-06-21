//! Contract test: /api/playlists/{id}/items — add, remove (by entry id), move (T021, US3).

mod common;

use axum::http::StatusCode;
use common::{build, login, mount_jellyfin_auth, send, temp_db_path};
use serde_json::json;
use wiremock::matchers::{method, path, query_param};
use wiremock::{Mock, MockServer, ResponseTemplate};

#[tokio::test]
async fn add_items_appends_in_order() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    Mock::given(method("POST"))
        .and(path("/Playlists/p1/Items"))
        .and(query_param("ids", "a,b"))
        .and(query_param("userId", "u-1"))
        .respond_with(ResponseTemplate::new(204))
        .mount(&server)
        .await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, _h, _b) = send(
        &app,
        "POST",
        "/api/playlists/p1/items",
        Some(json!({ "trackIds": ["a", "b"] })),
        Some(&cookie),
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn remove_items_targets_entry_by_playlist_item_id() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    // Remove must key on the per-entry id (handles duplicate tracks correctly).
    Mock::given(method("DELETE"))
        .and(path("/Playlists/p1/Items"))
        .and(query_param("entryIds", "pe2"))
        .respond_with(ResponseTemplate::new(204))
        .mount(&server)
        .await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, _h, _b) = send(
        &app,
        "DELETE",
        "/api/playlists/p1/items",
        Some(json!({ "playlistItemIds": ["pe2"] })),
        Some(&cookie),
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn move_item_reorders() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    Mock::given(method("POST"))
        .and(path("/Playlists/p1/Items/pe1/Move/2"))
        .respond_with(ResponseTemplate::new(204))
        .mount(&server)
        .await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, _h, _b) = send(
        &app,
        "POST",
        "/api/playlists/p1/items/pe1/move",
        Some(json!({ "toIndex": 2 })),
        Some(&cookie),
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn add_items_empty_400() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, _h, body) = send(
        &app,
        "POST",
        "/api/playlists/p1/items",
        Some(json!({ "trackIds": [] })),
        Some(&cookie),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(body["code"], "invalid_request");
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn items_no_cookie_401() {
    let db = temp_db_path();
    let app = build(&db).await;
    let (status, _h, body) = send(
        &app,
        "POST",
        "/api/playlists/p1/items",
        Some(json!({ "trackIds": ["a"] })),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body["code"], "no_session");
    let _ = std::fs::remove_file(&db);
}
