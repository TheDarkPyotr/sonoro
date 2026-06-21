//! Contract test: DELETE /api/auth/session (T030, US3) against a wiremock Jellyfin.

mod common;

use axum::http::StatusCode;
use common::{build, send, session_cookie, temp_db_path};
use serde_json::json;
use wiremock::matchers::{method, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

/// Jellyfin that logs in fine; `/Sessions/Logout` responds with `logout_status`.
async fn jellyfin(logout_status: u16) -> MockServer {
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
    Mock::given(method("POST"))
        .and(path("/Sessions/Logout"))
        .respond_with(ResponseTemplate::new(logout_status))
        .mount(&server)
        .await;
    server
}

async fn login_cookie(app: &axum::Router, addr: &str) -> String {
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
async fn logout_revokes_and_clears_record() {
    let jf = jellyfin(204).await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login_cookie(&app, &jf.uri()).await;

    let (status, headers, _b) =
        send(&app, "DELETE", "/api/auth/session", None, Some(&cookie)).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    // A cookie-clearing Set-Cookie is emitted on sign-out.
    assert!(session_cookie(&headers).is_some());

    // Record deleted → the same cookie is now no session.
    let (status2, _h2, body2) = send(&app, "GET", "/api/auth/session", None, Some(&cookie)).await;
    assert_eq!(status2, StatusCode::UNAUTHORIZED);
    assert_eq!(body2["code"], "no_session");
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn logout_completes_even_if_revocation_fails() {
    let jf = jellyfin(500).await; // Jellyfin revocation errors out
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login_cookie(&app, &jf.uri()).await;

    let (status, _h, _b) = send(&app, "DELETE", "/api/auth/session", None, Some(&cookie)).await;
    assert_eq!(
        status,
        StatusCode::NO_CONTENT,
        "local teardown completes even when revocation fails (SC-005)"
    );
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn logout_without_session_401() {
    let db = temp_db_path();
    let app = build(&db).await;
    let (status, _h, body) = send(&app, "DELETE", "/api/auth/session", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body["code"], "no_session");
    let _ = std::fs::remove_file(&db);
}
