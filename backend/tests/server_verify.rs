//! Contract test: POST /api/server/verify (T015, US1) against a wiremock Jellyfin.

mod common;

use axum::http::StatusCode;
use common::{build, send, temp_db_path};
use serde_json::json;
use wiremock::matchers::{method, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

async fn jellyfin(version: &str) -> MockServer {
    let server = MockServer::start().await;
    Mock::given(method("GET"))
        .and(path("/System/Info/Public"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "Id": "srv-123",
            "ServerName": "Living Room",
            "Version": version,
            "ProductName": "Jellyfin Server",
        })))
        .mount(&server)
        .await;
    server
}

#[tokio::test]
async fn verify_success_returns_verified_server() {
    let jf = jellyfin("10.10.3").await;
    let db = temp_db_path();
    let app = build(&db).await;

    let (status, _h, body) = send(
        &app,
        "POST",
        "/api/server/verify",
        Some(json!({ "address": jf.uri() })),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["serverName"], "Living Room");
    assert_eq!(body["serverId"], "srv-123");
    assert_eq!(body["version"], "10.10.3");
    assert!(body["baseUrl"].as_str().unwrap().starts_with("http://"));
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn verify_malformed_address_400() {
    let db = temp_db_path();
    let app = build(&db).await;
    let (status, _h, body) = send(
        &app,
        "POST",
        "/api/server/verify",
        Some(json!({ "address": "not a url" })),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(body["code"], "malformed_address");
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn verify_unreachable_502() {
    let db = temp_db_path();
    let app = build(&db).await;
    // Explicit http on a closed port → connection refused → server_unreachable.
    let (status, _h, body) = send(
        &app,
        "POST",
        "/api/server/verify",
        Some(json!({ "address": "http://127.0.0.1:1" })),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::BAD_GATEWAY);
    assert_eq!(body["code"], "server_unreachable");
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn verify_not_jellyfin_422() {
    let server = MockServer::start().await;
    Mock::given(method("GET"))
        .and(path("/System/Info/Public"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({ "foo": "bar" })))
        .mount(&server)
        .await;
    let db = temp_db_path();
    let app = build(&db).await;
    let (status, _h, body) = send(
        &app,
        "POST",
        "/api/server/verify",
        Some(json!({ "address": server.uri() })),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(body["code"], "not_jellyfin");
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn verify_incompatible_version_422() {
    let jf = jellyfin("10.7.0").await;
    let db = temp_db_path();
    let app = build(&db).await;
    let (status, _h, body) = send(
        &app,
        "POST",
        "/api/server/verify",
        Some(json!({ "address": jf.uri() })),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(body["code"], "incompatible_version");
    let _ = std::fs::remove_file(&db);
}
