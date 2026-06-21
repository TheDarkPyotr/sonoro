//! Contract test: POST /api/playback/report best-effort reporting (T022, polish/FR-013).

mod common;

use axum::http::StatusCode;
use common::{build, login, mount_jellyfin_auth, mount_playing_endpoints, send, temp_db_path};
use serde_json::json;
use wiremock::MockServer;

#[tokio::test]
async fn report_start_returns_204() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    mount_playing_endpoints(&server).await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, _h, _b) = send(
        &app,
        "POST",
        "/api/playback/report",
        Some(json!({ "trackId": "t1", "event": "start", "positionMs": 0 })),
        Some(&cookie),
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn report_is_best_effort_when_jellyfin_fails() {
    // No Sessions/Playing* mocks → those POSTs 404 upstream. Reporting must still succeed
    // locally (best-effort, never interrupts playback).
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, _h, _b) = send(
        &app,
        "POST",
        "/api/playback/report",
        Some(json!({ "trackId": "t1", "event": "progress", "positionMs": 5000 })),
        Some(&cookie),
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn report_no_cookie_401() {
    let db = temp_db_path();
    let app = build(&db).await;
    let (status, _h, body) = send(
        &app,
        "POST",
        "/api/playback/report",
        Some(json!({ "trackId": "t1", "event": "stop" })),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body["code"], "no_session");
    let _ = std::fs::remove_file(&db);
}
