//! Contract test: GET /api/images/{id} cover-art proxy (T010, US1) against wiremock.

mod common;

use axum::http::StatusCode;
use axum::http::header;
use common::{build, login, mount_jellyfin_auth, send, temp_db_path};
use wiremock::matchers::{method, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

async fn jellyfin() -> MockServer {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    // Only "al1" has an image; any other id falls through to wiremock's default 404.
    Mock::given(method("GET"))
        .and(path("/Items/al1/Images/Primary"))
        .respond_with(
            ResponseTemplate::new(200)
                .set_body_bytes(vec![0x89, 0x50, 0x4e, 0x47])
                .insert_header("content-type", "image/png")
                .insert_header("etag", "\"img-v1\""),
        )
        .mount(&server)
        .await;
    server
}

#[tokio::test]
async fn image_proxies_bytes_with_headers() {
    let jf = jellyfin().await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &jf.uri()).await;

    let (status, headers, _b) = send(&app, "GET", "/api/images/al1", None, Some(&cookie)).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(headers.get(header::CONTENT_TYPE).unwrap(), "image/png");
    assert!(
        headers.get(header::CACHE_CONTROL).is_some(),
        "proxied art must carry Cache-Control"
    );
    assert_eq!(headers.get(header::ETAG).unwrap(), "\"img-v1\"");
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn image_missing_is_404_not_found() {
    let jf = jellyfin().await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &jf.uri()).await;

    let (status, _h, body) = send(&app, "GET", "/api/images/nope", None, Some(&cookie)).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["code"], "not_found");
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn image_no_cookie_401() {
    let db = temp_db_path();
    let app = build(&db).await;
    let (status, _h, body) = send(&app, "GET", "/api/images/al1", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body["code"], "no_session");
    let _ = std::fs::remove_file(&db);
}
