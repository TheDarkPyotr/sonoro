//! Contract test: GET /api/library/artists/{id}/similar (feature 008, US4 "Fans also like")
//! against a wiremock Jellyfin. Verifies the mixed `/Items/{id}/Similar` results are filtered to
//! artists, and the empty-list degradation path.

mod common;

use axum::http::StatusCode;
use common::{
    album_item, artist_item, build, login, mount_jellyfin_auth, query_result, send, temp_db_path,
};
use wiremock::matchers::{method, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

/// Jellyfin answering `/Items/ar1/Similar` with `result`.
async fn jellyfin_with_similar(result: ResponseTemplate) -> MockServer {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    Mock::given(method("GET"))
        .and(path("/Items/ar1/Similar"))
        .respond_with(result)
        .mount(&server)
        .await;
    server
}

#[tokio::test]
async fn similar_returns_only_artists() {
    let mixed = query_result(
        vec![
            artist_item("ar2", "Kindred Echo", None, true),
            // A non-artist item (album) must be filtered out.
            album_item("al9", "Stray Album", "ar9", "Other", 2020, true),
            artist_item("ar3", "Pale Tide", None, false),
        ],
        3,
    );
    let jf = jellyfin_with_similar(ResponseTemplate::new(200).set_body_json(mixed)).await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &jf.uri()).await;

    let (status, _h, body) = send(
        &app,
        "GET",
        "/api/library/artists/ar1/similar",
        None,
        Some(&cookie),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let items = body["items"].as_array().unwrap();
    assert_eq!(items.len(), 2);
    assert_eq!(items[0]["id"], "ar2");
    assert_eq!(items[1]["id"], "ar3");
    assert_eq!(body["total"], 2);
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn similar_empty_ok() {
    let jf =
        jellyfin_with_similar(ResponseTemplate::new(200).set_body_json(query_result(vec![], 0)))
            .await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &jf.uri()).await;

    let (status, _h, body) = send(
        &app,
        "GET",
        "/api/library/artists/ar1/similar",
        None,
        Some(&cookie),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert!(body["items"].as_array().unwrap().is_empty());
    let _ = std::fs::remove_file(&db);
}
