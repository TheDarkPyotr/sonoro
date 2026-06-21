//! Contract test: GET /api/library/tracks/{id} now-playing metadata (T011, US1).

mod common;

use axum::http::StatusCode;
use common::{audio_item, build, login, mount_jellyfin_auth, send, temp_db_path};
use wiremock::matchers::{method, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

#[tokio::test]
async fn track_metadata_maps_now_playing_fields() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    Mock::given(method("GET"))
        .and(path("/Items/t1"))
        .respond_with(ResponseTemplate::new(200).set_body_json(audio_item(
            "t1",
            "Glass Harbour",
            "Vera Lune",
            "al1",
            "Slow Light",
            1_980_000_000,
            true,
        )))
        .mount(&server)
        .await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, _h, body) = send(&app, "GET", "/api/library/tracks/t1", None, Some(&cookie)).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["id"], "t1");
    assert_eq!(body["name"], "Glass Harbour");
    assert_eq!(body["artistName"], "Vera Lune");
    assert_eq!(body["albumId"], "al1");
    assert_eq!(body["albumName"], "Slow Light");
    assert_eq!(body["durationMs"], 198_000);
    assert_eq!(body["hasPrimaryImage"], true);
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn track_metadata_unknown_404() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, _h, body) = send(
        &app,
        "GET",
        "/api/library/tracks/ghost",
        None,
        Some(&cookie),
    )
    .await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["code"], "not_found");
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn track_metadata_no_cookie_401() {
    let db = temp_db_path();
    let app = build(&db).await;
    let (status, _h, body) = send(&app, "GET", "/api/library/tracks/t1", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body["code"], "no_session");
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn track_metadata_prefers_parent_album_for_links_and_art() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    let mut item = audio_item(
        "t1",
        "Glass Harbour",
        "Vera Lune",
        "3abf04e15be5b77056333de3991ad14b",
        "Slow Light",
        1_980_000_000,
        true,
    );
    item["ParentId"] = serde_json::json!("al1");
    Mock::given(method("GET"))
        .and(path("/Items/t1"))
        .respond_with(ResponseTemplate::new(200).set_body_json(item))
        .mount(&server)
        .await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, _h, body) = send(&app, "GET", "/api/library/tracks/t1", None, Some(&cookie)).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["albumId"], "al1");
    assert_eq!(body["albumName"], "Slow Light");
    assert_eq!(body["hasPrimaryImage"], true);
    let _ = std::fs::remove_file(&db);
}
