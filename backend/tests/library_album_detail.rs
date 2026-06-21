//! Contract test: GET /api/library/albums/{id} (T018, US2) against a wiremock Jellyfin.

mod common;

use axum::http::StatusCode;
use common::{
    album_item, build, login, mount_jellyfin_auth, query_result, send, temp_db_path, track_item,
};
use wiremock::matchers::{method, path, path_regex, query_param};
use wiremock::{Mock, MockServer, ResponseTemplate};

/// Jellyfin with one album `al1` (Vera Lune) and its two tracks.
async fn jellyfin_with_album() -> MockServer {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    // Single-item metadata.
    Mock::given(method("GET"))
        .and(path("/Items/al1"))
        .respond_with(ResponseTemplate::new(200).set_body_json(album_item(
            "al1",
            "Slow Light",
            "ar1",
            "Vera Lune",
            2025,
            true,
        )))
        .mount(&server)
        .await;
    // Tracks (ParentId query distinguishes this from any other /Items query).
    Mock::given(method("GET"))
        .and(path_regex(r"^/Items$"))
        .and(query_param("ParentId", "al1"))
        .respond_with(ResponseTemplate::new(200).set_body_json(query_result(
            vec![
                track_item("t1", "Glass Harbour", 1, 1, 1_980_000_000),
                track_item("t2", "Undertow", 2, 1, 2_420_000_000),
            ],
            2,
        )))
        .mount(&server)
        .await;
    server
}

#[tokio::test]
async fn album_detail_maps_metadata_and_ordered_tracks() {
    let jf = jellyfin_with_album().await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &jf.uri()).await;

    let (status, _h, body) =
        send(&app, "GET", "/api/library/albums/al1", None, Some(&cookie)).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["id"], "al1");
    assert_eq!(body["name"], "Slow Light");
    assert_eq!(body["artistId"], "ar1");
    assert_eq!(body["artistName"], "Vera Lune");
    assert_eq!(body["year"], 2025);
    assert_eq!(body["trackCount"], 2);
    assert_eq!(body["tracks"][0]["name"], "Glass Harbour");
    assert_eq!(body["tracks"][0]["trackNumber"], 1);
    assert_eq!(body["tracks"][0]["discNumber"], 1);
    // 1_980_000_000 ticks / 10_000 = 198_000 ms.
    assert_eq!(body["tracks"][0]["durationMs"], 198_000);
    // Track artist falls back to the album artist when the track has none.
    assert_eq!(body["tracks"][0]["artistName"], "Vera Lune");
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn album_detail_unknown_id_404() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    // /Items/ghost has no mock → wiremock returns 404 → not_found.
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, _h, body) = send(
        &app,
        "GET",
        "/api/library/albums/ghost",
        None,
        Some(&cookie),
    )
    .await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["code"], "not_found");
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn album_detail_no_cookie_401() {
    let db = temp_db_path();
    let app = build(&db).await;
    let (status, _h, body) = send(&app, "GET", "/api/library/albums/al1", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body["code"], "no_session");
    let _ = std::fs::remove_file(&db);
}
