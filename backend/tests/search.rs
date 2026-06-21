//! Contract test: GET /api/search — unified artists/albums/tracks search (feature 004).

mod common;

use axum::http::StatusCode;
use common::{
    album_item, artist_item, audio_item, build, login, mount_jellyfin_auth, playlist_container,
    query_result, send, temp_db_path, with_favorite,
};
use wiremock::matchers::{method, path, query_param};
use wiremock::{Mock, MockServer, ResponseTemplate};

#[tokio::test]
async fn search_returns_artists_albums_and_tracks() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    // The handler issues one query per type (distinguished by IncludeItemTypes).
    Mock::given(method("GET"))
        .and(path("/Items"))
        .and(query_param("IncludeItemTypes", "MusicArtist"))
        .respond_with(ResponseTemplate::new(200).set_body_json(query_result(
            vec![with_favorite(
                artist_item("ar1", "AC/DC", None, true),
                true,
            )],
            1,
        )))
        .mount(&server)
        .await;
    Mock::given(method("GET"))
        .and(path("/Items"))
        .and(query_param("IncludeItemTypes", "MusicAlbum"))
        .respond_with(ResponseTemplate::new(200).set_body_json(query_result(
            vec![with_favorite(
                album_item("al1", "Back in Black", "ar1", "AC/DC", 1980, true),
                false,
            )],
            1,
        )))
        .mount(&server)
        .await;
    Mock::given(method("GET"))
        .and(path("/Items"))
        .and(query_param("IncludeItemTypes", "Audio"))
        .respond_with(ResponseTemplate::new(200).set_body_json(query_result(
            vec![with_favorite(
                audio_item(
                    "t1",
                    "T.N.T.",
                    "AC/DC",
                    "al2",
                    "High Voltage",
                    1_980_000_000,
                    true,
                ),
                true,
            )],
            1,
        )))
        .mount(&server)
        .await;
    Mock::given(method("GET"))
        .and(path("/Items"))
        .and(query_param("IncludeItemTypes", "Playlist"))
        .respond_with(ResponseTemplate::new(200).set_body_json(query_result(
            vec![with_favorite(
                playlist_container("pl1", "Road Mix", Some(12), Some("For the drive"), true),
                false,
            )],
            1,
        )))
        .mount(&server)
        .await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, _h, body) = send(&app, "GET", "/api/search?q=acdc", None, Some(&cookie)).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["artists"][0]["id"], "ar1");
    assert_eq!(body["artists"][0]["name"], "AC/DC");
    assert_eq!(body["artists"][0]["isFavorite"], true);
    assert_eq!(body["albums"][0]["id"], "al1");
    assert_eq!(body["albums"][0]["name"], "Back in Black");
    assert_eq!(body["albums"][0]["isFavorite"], false);
    assert_eq!(body["tracks"][0]["id"], "t1");
    assert_eq!(body["tracks"][0]["albumName"], "High Voltage");
    assert_eq!(body["tracks"][0]["isFavorite"], true);
    assert_eq!(body["playlists"][0]["id"], "pl1");
    assert_eq!(body["playlists"][0]["name"], "Road Mix");
    assert_eq!(body["playlists"][0]["trackCount"], 12);
    assert_eq!(body["playlists"][0]["hasPrimaryImage"], true);
    assert_eq!(body["playlists"][0]["isFavorite"], false);
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn search_empty_query_returns_empty() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, _h, body) = send(&app, "GET", "/api/search?q=%20", None, Some(&cookie)).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["artists"].as_array().unwrap().len(), 0);
    assert_eq!(body["albums"].as_array().unwrap().len(), 0);
    assert_eq!(body["tracks"].as_array().unwrap().len(), 0);
    assert_eq!(body["playlists"].as_array().unwrap().len(), 0);
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn search_no_cookie_401() {
    let db = temp_db_path();
    let app = build(&db).await;
    let (status, _h, body) = send(&app, "GET", "/api/search?q=acdc", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body["code"], "no_session");
    let _ = std::fs::remove_file(&db);
}
