//! Integration test: a session created via login survives reopening a fresh SQLite pool,
//! simulating a backend restart (T025, US2 / SC-002).

mod common;

use axum::http::StatusCode;
use common::{build, send, session_cookie, temp_db_path};
use serde_json::json;
use wiremock::matchers::{method, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

#[tokio::test]
async fn session_survives_pool_restart() {
    let jf = MockServer::start().await;
    Mock::given(method("GET"))
        .and(path("/System/Info/Public"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "Id": "srv-1", "ServerName": "Home", "Version": "10.10.0", "ProductName": "Jellyfin Server",
        })))
        .mount(&jf)
        .await;
    Mock::given(method("POST"))
        .and(path("/Users/AuthenticateByName"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "AccessToken": "tok", "User": { "Id": "u-1", "Name": "alex" },
        })))
        .mount(&jf)
        .await;
    Mock::given(method("GET"))
        .and(path("/Users/Me"))
        .respond_with(
            ResponseTemplate::new(200).set_body_json(json!({ "Id": "u-1", "Name": "alex" })),
        )
        .mount(&jf)
        .await;

    let db = temp_db_path();

    // First "process": log in, capture the cookie, then drop the app + its pool.
    let cookie = {
        let app1 = build(&db).await;
        let (status, headers, _b) = send(
            &app1,
            "POST",
            "/api/auth/login",
            Some(json!({ "address": jf.uri(), "username": "alex", "password": "pw" })),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        session_cookie(&headers).expect("login cookie")
    };

    // Second "process": a brand-new pool over the same SQLite file.
    let app2 = build(&db).await;
    let (status, _h, body) = send(&app2, "GET", "/api/auth/session", None, Some(&cookie)).await;

    assert_eq!(
        status,
        StatusCode::OK,
        "session must persist across a pool restart"
    );
    assert_eq!(body["user"]["id"], "u-1");
    let _ = std::fs::remove_file(&db);
}
