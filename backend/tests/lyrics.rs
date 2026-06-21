//! Contract test: GET /api/library/tracks/{id}/lyrics (T017, US3).

mod common;

use axum::http::StatusCode;
use common::{build, login, lyrics_response, mount_jellyfin_auth, send, temp_db_path};
use wiremock::matchers::{method, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

#[tokio::test]
async fn timed_lyrics_are_synced_with_start_ms() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    Mock::given(method("GET"))
        .and(path("/Audio/t1/Lyrics"))
        .respond_with(
            ResponseTemplate::new(200).set_body_json(lyrics_response(vec![
                ("Intro", Some(0)),
                ("Verse", Some(50_000_000)), // 5s in ticks → 5000 ms
            ])),
        )
        .mount(&server)
        .await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, _h, body) = send(
        &app,
        "GET",
        "/api/library/tracks/t1/lyrics",
        None,
        Some(&cookie),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["synced"], true);
    assert_eq!(body["lines"][0]["text"], "Intro");
    assert_eq!(body["lines"][1]["startMs"], 5000);
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn plain_lyrics_are_not_synced() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    Mock::given(method("GET"))
        .and(path("/Audio/t1/Lyrics"))
        .respond_with(
            ResponseTemplate::new(200).set_body_json(lyrics_response(vec![
                ("Line one", None),
                ("Line two", None),
            ])),
        )
        .mount(&server)
        .await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, _h, body) = send(
        &app,
        "GET",
        "/api/library/tracks/t1/lyrics",
        None,
        Some(&cookie),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["synced"], false);
    assert_eq!(body["lines"][0]["startMs"], serde_json::Value::Null);
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn missing_lyrics_return_empty_200() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    Mock::given(method("GET"))
        .and(path("/Audio/t9/Lyrics"))
        .respond_with(ResponseTemplate::new(404))
        .mount(&server)
        .await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, _h, body) = send(
        &app,
        "GET",
        "/api/library/tracks/t9/lyrics",
        None,
        Some(&cookie),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["synced"], false);
    assert_eq!(body["lines"].as_array().unwrap().len(), 0);
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn lyrics_no_cookie_401() {
    let db = temp_db_path();
    let app = build(&db).await;
    let (status, _h, body) = send(&app, "GET", "/api/library/tracks/t1/lyrics", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body["code"], "no_session");
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn lyric_payload_variants_are_parsed() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    Mock::given(method("GET"))
        .and(path("/Audio/t1/Lyrics"))
        .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!([
            { "text": "Intro", "start": "00:05.000" },
            { "Text": "Verse", "Start": "50000000" }
        ])))
        .mount(&server)
        .await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, _h, body) = send(
        &app,
        "GET",
        "/api/library/tracks/t1/lyrics",
        None,
        Some(&cookie),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["synced"], true);
    assert_eq!(body["lines"][0]["text"], "Intro");
    assert_eq!(body["lines"][0]["startMs"], 5000);
    assert_eq!(body["lines"][1]["text"], "Verse");
    assert_eq!(body["lines"][1]["startMs"], 5000);
    let _ = std::fs::remove_file(&db);
}
