//! Contract test: GET /api/library/tracks?q= — editor track search (T015, US2).

mod common;

use axum::http::StatusCode;
use common::{audio_item, build, login, mount_jellyfin_auth, query_result, send, temp_db_path};
use wiremock::matchers::{method, path, query_param};
use wiremock::{Mock, MockServer, ResponseTemplate};

#[tokio::test]
async fn track_search_returns_matches_with_album_fields() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    Mock::given(method("GET"))
        .and(path("/Items"))
        .and(query_param("IncludeItemTypes", "Audio"))
        .and(query_param("SearchTerm", "glass"))
        .respond_with(ResponseTemplate::new(200).set_body_json(query_result(
            vec![audio_item(
                "t1",
                "Glass Harbour",
                "Vera Lune",
                "al1",
                "Slow Light",
                1_980_000_000,
                true,
            )],
            1,
        )))
        .mount(&server)
        .await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, _h, body) = send(
        &app,
        "GET",
        "/api/library/tracks?q=glass",
        None,
        Some(&cookie),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let items = body["items"].as_array().unwrap();
    assert_eq!(items.len(), 1);
    assert_eq!(items[0]["id"], "t1");
    assert_eq!(items[0]["name"], "Glass Harbour");
    assert_eq!(items[0]["artistName"], "Vera Lune");
    assert_eq!(items[0]["albumId"], "al1");
    assert_eq!(items[0]["albumName"], "Slow Light");
    assert_eq!(items[0]["durationMs"], 198_000);
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn track_search_empty_result() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    Mock::given(method("GET"))
        .and(path("/Items"))
        .and(query_param("IncludeItemTypes", "Audio"))
        .respond_with(ResponseTemplate::new(200).set_body_json(query_result(vec![], 0)))
        .mount(&server)
        .await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, _h, body) = send(
        &app,
        "GET",
        "/api/library/tracks?q=zzz",
        None,
        Some(&cookie),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["items"].as_array().unwrap().len(), 0);
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn track_search_no_cookie_401() {
    let db = temp_db_path();
    let app = build(&db).await;
    let (status, _h, body) = send(&app, "GET", "/api/library/tracks?q=glass", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body["code"], "no_session");
    let _ = std::fs::remove_file(&db);
}
