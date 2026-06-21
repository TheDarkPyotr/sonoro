//! Contract test: GET /api/library/artists/{id} (T023, US3) against a wiremock Jellyfin.

mod common;

use axum::http::StatusCode;
use common::{
    album_item, artist_item, build, login, mount_jellyfin_auth, query_result, send, temp_db_path,
    with_backdrop, with_child_count, with_favorite, with_genres,
};
use wiremock::matchers::{method, path, path_regex, query_param};
use wiremock::{Mock, MockServer, ResponseTemplate};

/// Jellyfin with artist `ar1` (favorited, with a backdrop + genres) and a discography of two albums.
async fn jellyfin_with_artist(discography: ResponseTemplate) -> MockServer {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    let artist = with_genres(
        with_backdrop(with_favorite(
            artist_item("ar1", "Vera Lune", Some("Dreamy alt-pop."), true),
            true,
        )),
        &["Alt-Pop", "Dream Pop"],
    );
    Mock::given(method("GET"))
        .and(path("/Items/ar1"))
        .respond_with(ResponseTemplate::new(200).set_body_json(artist))
        .mount(&server)
        .await;
    Mock::given(method("GET"))
        .and(path_regex(r"^/Items$"))
        .and(query_param("AlbumArtistIds", "ar1"))
        .respond_with(discography)
        .mount(&server)
        .await;
    server
}

#[tokio::test]
async fn artist_detail_maps_metadata_and_discography() {
    let disco = query_result(
        vec![
            with_child_count(
                album_item("al1", "Slow Light", "ar1", "Vera Lune", 2025, true),
                11,
            ),
            with_child_count(
                album_item("al2", "First Light", "ar1", "Vera Lune", 2021, false),
                3,
            ),
        ],
        2,
    );
    let jf = jellyfin_with_artist(ResponseTemplate::new(200).set_body_json(disco)).await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &jf.uri()).await;

    let (status, _h, body) =
        send(&app, "GET", "/api/library/artists/ar1", None, Some(&cookie)).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["id"], "ar1");
    assert_eq!(body["name"], "Vera Lune");
    assert_eq!(body["overview"], "Dreamy alt-pop.");
    assert_eq!(body["hasPrimaryImage"], true);
    // Feature 008 fields on the detail payload.
    assert_eq!(body["hasBackdrop"], true);
    assert_eq!(body["isFavorite"], true);
    assert_eq!(body["genres"], serde_json::json!(["Alt-Pop", "Dream Pop"]));
    assert_eq!(body["albums"].as_array().unwrap().len(), 2);
    assert_eq!(body["albums"][0]["id"], "al1");
    // Album track counts drive the discography Single/EP/Album split.
    assert_eq!(body["albums"][0]["trackCount"], 11);
    assert_eq!(body["albums"][1]["trackCount"], 3);
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn artist_detail_empty_discography_ok() {
    let jf =
        jellyfin_with_artist(ResponseTemplate::new(200).set_body_json(query_result(vec![], 0)))
            .await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &jf.uri()).await;

    let (status, _h, body) =
        send(&app, "GET", "/api/library/artists/ar1", None, Some(&cookie)).await;
    assert_eq!(status, StatusCode::OK);
    assert!(body["albums"].as_array().unwrap().is_empty());
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn artist_detail_unknown_id_404() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, _h, body) = send(
        &app,
        "GET",
        "/api/library/artists/ghost",
        None,
        Some(&cookie),
    )
    .await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["code"], "not_found");
    let _ = std::fs::remove_file(&db);
}
