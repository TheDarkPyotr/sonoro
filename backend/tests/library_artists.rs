//! Contract test: GET /api/library/artists (T009, US1) against a wiremock Jellyfin.

mod common;

use axum::http::StatusCode;
use common::{artist_item, build, login, mount_jellyfin_auth, query_result, send, temp_db_path};
use wiremock::matchers::{method, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

async fn jellyfin(items: ResponseTemplate) -> MockServer {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    Mock::given(method("GET"))
        .and(path("/Artists/AlbumArtists"))
        .respond_with(items)
        .mount(&server)
        .await;
    server
}

#[tokio::test]
async fn artists_list_maps_to_page() {
    let body = query_result(
        vec![
            artist_item("ar1", "Vera Lune", None, true),
            artist_item("ar2", "Kit North", None, false),
        ],
        2,
    );
    let jf = jellyfin(ResponseTemplate::new(200).set_body_json(body)).await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &jf.uri()).await;

    let (status, _h, body) = send(&app, "GET", "/api/library/artists", None, Some(&cookie)).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["total"], 2);
    assert_eq!(body["items"][0]["id"], "ar1");
    assert_eq!(body["items"][0]["name"], "Vera Lune");
    assert_eq!(body["items"][0]["hasPrimaryImage"], true);
    assert_eq!(body["items"][1]["hasPrimaryImage"], false);
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn artists_no_cookie_401() {
    let db = temp_db_path();
    let app = build(&db).await;
    let (status, _h, body) = send(&app, "GET", "/api/library/artists", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body["code"], "no_session");
    let _ = std::fs::remove_file(&db);
}
