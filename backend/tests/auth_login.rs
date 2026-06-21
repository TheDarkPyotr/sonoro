//! Contract test: POST /api/auth/login (T016, US1) against a wiremock Jellyfin.

mod common;

use axum::http::StatusCode;
use common::{build, send, session_cookie, temp_db_path};
use serde_json::json;
use wiremock::matchers::{method, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

/// Mount a Jellyfin that verifies fine and authenticates with `auth_status`.
async fn jellyfin(auth_status: u16) -> MockServer {
    let server = MockServer::start().await;
    Mock::given(method("GET"))
        .and(path("/System/Info/Public"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "Id": "srv-1", "ServerName": "Home", "Version": "10.10.0", "ProductName": "Jellyfin Server",
        })))
        .mount(&server)
        .await;

    let auth = if auth_status == 200 {
        ResponseTemplate::new(200).set_body_json(json!({
            "AccessToken": "secret-token",
            "User": { "Id": "u-1", "Name": "alex", "PrimaryImageTag": "img-1" },
        }))
    } else {
        ResponseTemplate::new(auth_status)
    };
    Mock::given(method("POST"))
        .and(path("/Users/AuthenticateByName"))
        .respond_with(auth)
        .mount(&server)
        .await;
    server
}

#[tokio::test]
async fn login_success_sets_cookie_and_returns_user_server() {
    let jf = jellyfin(200).await;
    let db = temp_db_path();
    let app = build(&db).await;

    let (status, headers, body) = send(
        &app,
        "POST",
        "/api/auth/login",
        Some(json!({ "address": jf.uri(), "username": "alex", "password": "pw" })),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["user"]["name"], "alex");
    assert_eq!(body["user"]["id"], "u-1");
    assert_eq!(body["server"]["serverName"], "Home");
    // The Jellyfin token must NEVER reach the browser.
    assert!(
        !serde_json::to_string(&body)
            .unwrap()
            .contains("secret-token")
    );
    assert!(
        session_cookie(&headers).is_some(),
        "login must set the session cookie"
    );
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn login_invalid_credentials_401() {
    let jf = jellyfin(401).await;
    let db = temp_db_path();
    let app = build(&db).await;

    let (status, _h, body) = send(
        &app,
        "POST",
        "/api/auth/login",
        Some(json!({ "address": jf.uri(), "username": "alex", "password": "wrong" })),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body["code"], "invalid_credentials");
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn login_missing_field_400() {
    let db = temp_db_path();
    let app = build(&db).await;
    let (status, _h, body) = send(
        &app,
        "POST",
        "/api/auth/login",
        Some(json!({ "address": "http://x", "username": "", "password": "" })),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(body["code"], "missing_field");
    let _ = std::fs::remove_file(&db);
}
