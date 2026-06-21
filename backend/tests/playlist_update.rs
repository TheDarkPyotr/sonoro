//! Contract test: PATCH/DELETE /api/playlists/{id} — rename, describe, delete (T020, US3).

mod common;

use axum::http::StatusCode;
use common::{build, login, mount_jellyfin_auth, playlist_container, send, temp_db_path};
use serde_json::json;
use wiremock::matchers::{body_partial_json, method, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

#[tokio::test]
async fn update_playlist_renames_and_describes() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    // Read-modify-write: GET the item, then POST it back with updated Name/Overview.
    Mock::given(method("GET"))
        .and(path("/Items/p1"))
        .respond_with(ResponseTemplate::new(200).set_body_json(playlist_container(
            "p1",
            "Old Name",
            Some(3),
            Some("old"),
            false,
        )))
        .mount(&server)
        .await;
    Mock::given(method("POST"))
        .and(path("/Items/p1"))
        .and(body_partial_json(
            json!({ "Name": "New Name", "Overview": "new desc" }),
        ))
        .respond_with(ResponseTemplate::new(204))
        .mount(&server)
        .await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, _h, _b) = send(
        &app,
        "PATCH",
        "/api/playlists/p1",
        Some(json!({ "name": "New Name", "description": "new desc" })),
        Some(&cookie),
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn update_playlist_no_fields_400() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, _h, body) = send(
        &app,
        "PATCH",
        "/api/playlists/p1",
        Some(json!({})),
        Some(&cookie),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(body["code"], "invalid_request");
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn delete_playlist_204() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    Mock::given(method("DELETE"))
        .and(path("/Items/p1"))
        .respond_with(ResponseTemplate::new(204))
        .mount(&server)
        .await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, _h, _b) = send(&app, "DELETE", "/api/playlists/p1", None, Some(&cookie)).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn delete_playlist_unknown_404() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    Mock::given(method("DELETE"))
        .and(path("/Items/ghost"))
        .respond_with(ResponseTemplate::new(404))
        .mount(&server)
        .await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, _h, body) =
        send(&app, "DELETE", "/api/playlists/ghost", None, Some(&cookie)).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["code"], "not_found");
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn update_playlist_no_cookie_401() {
    let db = temp_db_path();
    let app = build(&db).await;
    let (status, _h, body) = send(
        &app,
        "PATCH",
        "/api/playlists/p1",
        Some(json!({ "name": "x" })),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body["code"], "no_session");
    let _ = std::fs::remove_file(&db);
}
