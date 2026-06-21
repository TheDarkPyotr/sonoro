//! Contract test: GET /api/playlists — list the user's playlists (T007, US1).

mod common;

use axum::http::StatusCode;
use common::{
    build, login, mount_jellyfin_auth, playlist_container, query_result, send, temp_db_path,
};
use wiremock::matchers::{method, path, query_param};
use wiremock::{Mock, MockServer, ResponseTemplate};

#[tokio::test]
async fn playlists_list_returns_user_playlists() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    Mock::given(method("GET"))
        .and(path("/Items"))
        .and(query_param("IncludeItemTypes", "Playlist"))
        .respond_with(ResponseTemplate::new(200).set_body_json(query_result(
            vec![
                playlist_container("p1", "Late Nights", Some(6), None, true),
                playlist_container("p2", "Focus Flow", Some(5), None, false),
            ],
            2,
        )))
        .mount(&server)
        .await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, _h, body) = send(&app, "GET", "/api/playlists", None, Some(&cookie)).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["items"].as_array().unwrap().len(), 2);
    assert_eq!(body["items"][0]["id"], "p1");
    assert_eq!(body["items"][0]["name"], "Late Nights");
    assert_eq!(body["items"][0]["trackCount"], 6);
    assert_eq!(body["items"][0]["hasPrimaryImage"], true);
    assert_eq!(body["items"][1]["hasPrimaryImage"], false);
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn playlists_list_no_cookie_401() {
    let db = temp_db_path();
    let app = build(&db).await;
    let (status, _h, body) = send(&app, "GET", "/api/playlists", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body["code"], "no_session");
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn playlists_list_upstream_error_502() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    Mock::given(method("GET"))
        .and(path("/Items"))
        .and(query_param("IncludeItemTypes", "Playlist"))
        .respond_with(ResponseTemplate::new(500))
        .mount(&server)
        .await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, _h, body) = send(&app, "GET", "/api/playlists", None, Some(&cookie)).await;
    assert_eq!(status, StatusCode::BAD_GATEWAY);
    assert_eq!(body["code"], "upstream_error");
    let _ = std::fs::remove_file(&db);
}
