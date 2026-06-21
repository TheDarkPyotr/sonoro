//! Contract test: GET /api/library/albums (T008, US1) against a wiremock Jellyfin.

mod common;

use axum::http::StatusCode;
use common::{album_item, build, login, mount_jellyfin_auth, query_result, send, temp_db_path};
use wiremock::matchers::{method, path_regex, query_param};
use wiremock::{Mock, MockServer, ResponseTemplate};

async fn jellyfin(items: wiremock::ResponseTemplate) -> MockServer {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    Mock::given(method("GET"))
        .and(path_regex(r"^/Items$"))
        .and(query_param("IncludeItemTypes", "MusicAlbum"))
        .respond_with(items)
        .mount(&server)
        .await;
    server
}

#[tokio::test]
async fn albums_list_maps_to_page() {
    let body = query_result(
        vec![
            album_item("al1", "Slow Light", "ar1", "Vera Lune", 2025, true),
            album_item("al2", "Paper Moons", "ar2", "Kit North", 2024, false),
        ],
        2,
    );
    let jf = jellyfin(ResponseTemplate::new(200).set_body_json(body)).await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &jf.uri()).await;

    let (status, _h, body) = send(&app, "GET", "/api/library/albums", None, Some(&cookie)).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["total"], 2);
    assert_eq!(body["items"][0]["id"], "al1");
    assert_eq!(body["items"][0]["name"], "Slow Light");
    assert_eq!(body["items"][0]["artistId"], "ar1");
    assert_eq!(body["items"][0]["artistName"], "Vera Lune");
    assert_eq!(body["items"][0]["year"], 2025);
    assert_eq!(body["items"][0]["hasPrimaryImage"], true);
    assert_eq!(body["items"][1]["hasPrimaryImage"], false);
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn albums_paging_echoed() {
    let jf = jellyfin(ResponseTemplate::new(200).set_body_json(query_result(vec![], 0))).await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &jf.uri()).await;

    let (status, _h, body) = send(
        &app,
        "GET",
        "/api/library/albums?limit=10&offset=20",
        None,
        Some(&cookie),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["limit"], 10);
    assert_eq!(body["offset"], 20);
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn albums_empty_library_is_not_an_error() {
    let jf = jellyfin(ResponseTemplate::new(200).set_body_json(query_result(vec![], 0))).await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &jf.uri()).await;

    let (status, _h, body) = send(&app, "GET", "/api/library/albums", None, Some(&cookie)).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["total"], 0);
    assert!(body["items"].as_array().unwrap().is_empty());
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn albums_no_cookie_401() {
    let db = temp_db_path();
    let app = build(&db).await;
    let (status, _h, body) = send(&app, "GET", "/api/library/albums", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body["code"], "no_session");
    let _ = std::fs::remove_file(&db);
}
