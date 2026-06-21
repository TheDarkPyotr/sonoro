//! Contract test: POST /api/playlists — create a playlist (T014, US2).

mod common;

use axum::http::StatusCode;
use common::{build, login, mount_jellyfin_auth, send, temp_db_path};
use serde_json::json;
use wiremock::matchers::{body_partial_json, method, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

#[tokio::test]
async fn create_playlist_sends_name_and_ordered_ids() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    // Upstream create — assert Name + ordered Ids reach Jellyfin; return the new id.
    Mock::given(method("POST"))
        .and(path("/Playlists"))
        .and(body_partial_json(
            json!({ "Name": "My Mix", "Ids": ["s1", "s2", "s3"] }),
        ))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({ "Id": "new-pl" })))
        .mount(&server)
        .await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, _h, body) = send(
        &app,
        "POST",
        "/api/playlists",
        Some(json!({ "name": "My Mix", "trackIds": ["s1", "s2", "s3"] })),
        Some(&cookie),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(body["id"], "new-pl");
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn create_playlist_blank_name_400() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, _h, body) = send(
        &app,
        "POST",
        "/api/playlists",
        Some(json!({ "name": "   ", "trackIds": ["s1"] })),
        Some(&cookie),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(body["code"], "invalid_request");
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn create_playlist_no_cookie_401() {
    let db = temp_db_path();
    let app = build(&db).await;
    let (status, _h, body) = send(
        &app,
        "POST",
        "/api/playlists",
        Some(json!({ "name": "My Mix", "trackIds": ["s1"] })),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body["code"], "no_session");
    let _ = std::fs::remove_file(&db);
}
