//! Contract test: GET /api/auth/session (T024, US2) against a wiremock Jellyfin.

mod common;

use axum::Router;
use axum::http::StatusCode;
use common::{build, send, session_cookie, temp_db_path};
use serde_json::json;
use wiremock::matchers::{method, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

/// Jellyfin that logs in successfully; `/Users/Me` responds with `me_status`.
async fn jellyfin(me_status: u16) -> MockServer {
    let server = MockServer::start().await;
    Mock::given(method("GET"))
        .and(path("/System/Info/Public"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "Id": "srv-1", "ServerName": "Home", "Version": "10.10.0", "ProductName": "Jellyfin Server",
        })))
        .mount(&server)
        .await;
    Mock::given(method("POST"))
        .and(path("/Users/AuthenticateByName"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "AccessToken": "tok", "User": { "Id": "u-1", "Name": "alex" },
        })))
        .mount(&server)
        .await;
    let me = if me_status == 200 {
        ResponseTemplate::new(200)
            .set_body_json(json!({ "Id": "u-1", "Name": "alex", "PrimaryImageTag": "img" }))
    } else {
        ResponseTemplate::new(me_status)
    };
    Mock::given(method("GET"))
        .and(path("/Users/Me"))
        .respond_with(me)
        .mount(&server)
        .await;
    server
}

async fn login(app: &Router, addr: &str) -> String {
    let (status, headers, _b) = send(
        app,
        "POST",
        "/api/auth/login",
        Some(json!({ "address": addr, "username": "alex", "password": "pw" })),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    session_cookie(&headers).expect("login cookie")
}

#[tokio::test]
async fn session_valid_returns_user_and_server() {
    let jf = jellyfin(200).await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &jf.uri()).await;

    let (status, _h, body) = send(&app, "GET", "/api/auth/session", None, Some(&cookie)).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["user"]["id"], "u-1");
    assert_eq!(body["server"]["serverName"], "Home");
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn session_no_cookie_401() {
    let db = temp_db_path();
    let app = build(&db).await;
    let (status, _h, body) = send(&app, "GET", "/api/auth/session", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body["code"], "no_session");
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn session_rejected_token_deletes_record() {
    let jf = jellyfin(401).await; // Jellyfin rejects the token at /Users/Me
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &jf.uri()).await;

    let (status, _h, body) = send(&app, "GET", "/api/auth/session", None, Some(&cookie)).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body["code"], "no_session");

    // Record was deleted (FR-006) → still unauthorized on retry with the same cookie.
    let (status2, _h2, _b2) = send(&app, "GET", "/api/auth/session", None, Some(&cookie)).await;
    assert_eq!(status2, StatusCode::UNAUTHORIZED);
    let _ = std::fs::remove_file(&db);
}
