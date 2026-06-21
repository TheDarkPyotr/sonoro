//! Contract test: GET /api/stream/{id} audio proxy (T010, US1) against wiremock.

mod common;

use axum::http::StatusCode;
use axum::http::header;
use common::{build, login, mount_jellyfin_auth, send, temp_db_path};
use http_body_util::BodyExt;
use tower::ServiceExt;
use wiremock::matchers::{header_exists, method, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

/// Raw request helper that lets us set a Range header and inspect status + headers
/// (the JSON `send` helper can't carry arbitrary request headers).
async fn get_stream(
    app: &axum::Router,
    path_str: &str,
    cookie: &str,
    range: Option<&str>,
) -> (StatusCode, axum::http::HeaderMap) {
    let mut builder = axum::http::Request::builder()
        .method("GET")
        .uri(path_str)
        .header("cookie", cookie);
    if let Some(r) = range {
        builder = builder.header("range", r);
    }
    let req = builder.body(axum::body::Body::empty()).unwrap();
    let res = app.clone().oneshot(req).await.unwrap();
    let status = res.status();
    let headers = res.headers().clone();
    let _ = res.into_body().collect().await.unwrap();
    (status, headers)
}

#[tokio::test]
async fn stream_full_200_with_headers() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    Mock::given(method("GET"))
        .and(path("/Audio/t1/stream"))
        .respond_with(
            ResponseTemplate::new(200)
                .set_body_bytes(vec![1, 2, 3, 4])
                .insert_header("content-type", "audio/mpeg")
                .insert_header("accept-ranges", "bytes"),
        )
        .mount(&server)
        .await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, headers) = get_stream(&app, "/api/stream/t1", &cookie, None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(headers.get(header::CONTENT_TYPE).unwrap(), "audio/mpeg");
    assert_eq!(headers.get(header::ACCEPT_RANGES).unwrap(), "bytes");
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn stream_range_returns_206_partial() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    // Only matches when a Range header is present → 206 with Content-Range.
    Mock::given(method("GET"))
        .and(path("/Audio/t1/stream"))
        .and(header_exists("range"))
        .respond_with(
            ResponseTemplate::new(206)
                .set_body_bytes(vec![2, 3])
                .insert_header("content-type", "audio/mpeg")
                .insert_header("content-range", "bytes 1-2/4")
                .insert_header("accept-ranges", "bytes"),
        )
        .mount(&server)
        .await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, headers) = get_stream(&app, "/api/stream/t1", &cookie, Some("bytes=1-2")).await;
    assert_eq!(status, StatusCode::PARTIAL_CONTENT);
    assert_eq!(headers.get(header::CONTENT_RANGE).unwrap(), "bytes 1-2/4");
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn stream_unknown_track_404() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await; // no /Audio mock → wiremock 404
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, _h, body) = send(&app, "GET", "/api/stream/ghost", None, Some(&cookie)).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["code"], "not_found");
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn stream_no_cookie_401() {
    let db = temp_db_path();
    let app = build(&db).await;
    let (status, _h, body) = send(&app, "GET", "/api/stream/t1", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body["code"], "no_session");
    let _ = std::fs::remove_file(&db);
}
