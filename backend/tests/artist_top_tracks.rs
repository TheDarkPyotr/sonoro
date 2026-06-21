//! Contract test: GET /api/library/artists/{id}/top-tracks (feature 008, US2 "Popular") against
//! a wiremock Jellyfin. Verifies play count + duration mapping, order preservation, and the
//! empty-list degradation path.

mod common;

use axum::http::StatusCode;
use common::{
    build, login, mount_jellyfin_auth, query_result, send, temp_db_path, track_item,
    with_play_count,
};
use wiremock::matchers::{method, path_regex, query_param};
use wiremock::{Mock, MockServer, ResponseTemplate};

/// Jellyfin answering the by-artist Audio query (`ArtistIds=ar1`) with `result`.
async fn jellyfin_with_top_tracks(result: ResponseTemplate) -> MockServer {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    Mock::given(method("GET"))
        .and(path_regex(r"^/Items$"))
        .and(query_param("ArtistIds", "ar1"))
        .respond_with(result)
        .mount(&server)
        .await;
    server
}

#[tokio::test]
async fn top_tracks_map_play_count_and_duration_in_order() {
    let tracks = query_result(
        vec![
            with_play_count(track_item("t1", "Most Played", 1, 1, 2_000_000_000), 42),
            with_play_count(track_item("t2", "Less Played", 2, 1, 1_800_000_000), 7),
            track_item("t3", "Never Played", 3, 1, 1_500_000_000),
        ],
        3,
    );
    let jf = jellyfin_with_top_tracks(ResponseTemplate::new(200).set_body_json(tracks)).await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &jf.uri()).await;

    let (status, _h, body) = send(
        &app,
        "GET",
        "/api/library/artists/ar1/top-tracks",
        None,
        Some(&cookie),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let items = body["items"].as_array().unwrap();
    assert_eq!(items.len(), 3);
    // Backend preserves Jellyfin's PlayCount-descending order.
    assert_eq!(items[0]["id"], "t1");
    assert_eq!(items[0]["playCount"], 42);
    assert_eq!(items[0]["durationMs"], 200_000); // 2_000_000_000 ticks / 10_000
    assert_eq!(items[1]["playCount"], 7);
    // A never-played track carries no count (null), not a fabricated 0.
    assert!(items[2]["playCount"].is_null());
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn top_tracks_empty_ok() {
    let jf = jellyfin_with_top_tracks(
        ResponseTemplate::new(200).set_body_json(query_result(vec![], 0)),
    )
    .await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &jf.uri()).await;

    let (status, _h, body) = send(
        &app,
        "GET",
        "/api/library/artists/ar1/top-tracks",
        None,
        Some(&cookie),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert!(body["items"].as_array().unwrap().is_empty());
    let _ = std::fs::remove_file(&db);
}
