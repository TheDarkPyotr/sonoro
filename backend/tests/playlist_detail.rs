//! Contract test: GET /api/playlists/{id} — metadata + ordered items (T008, US1).

mod common;

use axum::http::StatusCode;
use common::{
    build, login, mount_jellyfin_auth, playlist_container, playlist_entry, query_result, send,
    temp_db_path,
};
use wiremock::matchers::{method, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

#[tokio::test]
async fn playlist_detail_maps_items_and_summary() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    // Playlist metadata (name / description / cover).
    Mock::given(method("GET"))
        .and(path("/Items/p1"))
        .respond_with(ResponseTemplate::new(200).set_body_json(playlist_container(
            "p1",
            "Late Nights",
            Some(2),
            Some("Small-hours instrumentals."),
            true,
        )))
        .mount(&server)
        .await;
    // Ordered entries, each with its PlaylistItemId.
    Mock::given(method("GET"))
        .and(path("/Playlists/p1/Items"))
        .respond_with(ResponseTemplate::new(200).set_body_json(query_result(
            vec![
                playlist_entry(
                    "t1",
                    "Glass Harbour",
                    "Vera Lune",
                    "al1",
                    "Slow Light",
                    1_980_000_000,
                    "pe1",
                    true,
                ),
                playlist_entry(
                    "t2",
                    "Saltwater",
                    "Vera Lune",
                    "al1",
                    "Slow Light",
                    2_210_000_000,
                    "pe2",
                    true,
                ),
            ],
            2,
        )))
        .mount(&server)
        .await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, _h, body) = send(&app, "GET", "/api/playlists/p1", None, Some(&cookie)).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["id"], "p1");
    assert_eq!(body["name"], "Late Nights");
    assert_eq!(body["description"], "Small-hours instrumentals.");
    assert_eq!(body["owner"], "alex");
    assert_eq!(body["trackCount"], 2);
    assert_eq!(body["hasPrimaryImage"], true);
    // 198000 + 221000 ms
    assert_eq!(body["durationMs"], 419_000);
    let items = body["items"].as_array().unwrap();
    assert_eq!(items.len(), 2);
    assert_eq!(items[0]["playlistItemId"], "pe1");
    assert_eq!(items[0]["track"]["id"], "t1");
    assert_eq!(items[0]["track"]["albumName"], "Slow Light");
    assert_eq!(items[0]["track"]["durationMs"], 198_000);
    assert_eq!(items[1]["playlistItemId"], "pe2");
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn playlist_detail_unknown_404() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, _h, body) = send(&app, "GET", "/api/playlists/ghost", None, Some(&cookie)).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["code"], "not_found");
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn playlist_detail_no_cookie_401() {
    let db = temp_db_path();
    let app = build(&db).await;
    let (status, _h, body) = send(&app, "GET", "/api/playlists/p1", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body["code"], "no_session");
    let _ = std::fs::remove_file(&db);
}
