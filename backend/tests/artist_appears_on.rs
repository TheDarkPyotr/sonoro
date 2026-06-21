//! Contract test: GET /api/library/artists/{id}/appears-on (feature 008, US4 "Appears On")
//! against a wiremock Jellyfin. Verifies guest-appearance albums are returned with the artist's
//! own discography excluded, plus the empty-list degradation path.

mod common;

use axum::http::StatusCode;
use common::{
    album_item, build, login, mount_jellyfin_auth, query_result, send, temp_db_path,
};
use wiremock::matchers::{method, path_regex, query_param};
use wiremock::{Mock, MockServer, ResponseTemplate};

/// Jellyfin answering the artist's own discography (`AlbumArtistIds=ar1`) and their contributing
/// albums (`ContributingArtistIds=ar1`) separately.
async fn jellyfin_with_appearances(own: ResponseTemplate, contrib: ResponseTemplate) -> MockServer {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    Mock::given(method("GET"))
        .and(path_regex(r"^/Items$"))
        .and(query_param("AlbumArtistIds", "ar1"))
        .respond_with(own)
        .mount(&server)
        .await;
    Mock::given(method("GET"))
        .and(path_regex(r"^/Items$"))
        .and(query_param("ContributingArtistIds", "ar1"))
        .respond_with(contrib)
        .mount(&server)
        .await;
    server
}

#[tokio::test]
async fn appears_on_excludes_own_discography() {
    let own = query_result(
        vec![album_item("al1", "Own Album", "ar1", "Vera Lune", 2024, true)],
        1,
    );
    let contrib = query_result(
        vec![
            // Their own album also matches ContributingArtistIds → must be excluded.
            album_item("al1", "Own Album", "ar1", "Vera Lune", 2024, true),
            // A compilation they guest on → kept.
            album_item("al2", "Various Stars", "ar9", "Various Artists", 2023, true),
        ],
        2,
    );
    let jf = jellyfin_with_appearances(
        ResponseTemplate::new(200).set_body_json(own),
        ResponseTemplate::new(200).set_body_json(contrib),
    )
    .await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &jf.uri()).await;

    let (status, _h, body) = send(
        &app,
        "GET",
        "/api/library/artists/ar1/appears-on",
        None,
        Some(&cookie),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let items = body["items"].as_array().unwrap();
    assert_eq!(items.len(), 1);
    assert_eq!(items[0]["id"], "al2");
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn appears_on_empty_ok() {
    let jf = jellyfin_with_appearances(
        ResponseTemplate::new(200).set_body_json(query_result(vec![], 0)),
        ResponseTemplate::new(200).set_body_json(query_result(vec![], 0)),
    )
    .await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &jf.uri()).await;

    let (status, _h, body) = send(
        &app,
        "GET",
        "/api/library/artists/ar1/appears-on",
        None,
        Some(&cookie),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert!(body["items"].as_array().unwrap().is_empty());
    let _ = std::fs::remove_file(&db);
}
