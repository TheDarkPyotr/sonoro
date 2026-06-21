//! Contract test: favorites (like) toggle + isFavorite mapping (T011, US2).

mod common;

use axum::http::StatusCode;
use common::{
    audio_item, build, login, mount_favorite_endpoints, mount_jellyfin_auth, send, temp_db_path,
    with_favorite,
};
use wiremock::matchers::{method, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

#[tokio::test]
async fn set_and_unset_favorite_204() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    mount_favorite_endpoints(&server, "u-1").await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, _h, _b) = send(&app, "POST", "/api/favorites/t1", None, Some(&cookie)).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (status, _h, _b) = send(&app, "DELETE", "/api/favorites/t1", None, Some(&cookie)).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn favorite_unknown_item_404() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    Mock::given(method("POST"))
        .and(path("/UserFavoriteItems/ghost"))
        .respond_with(ResponseTemplate::new(404))
        .mount(&server)
        .await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, _h, body) = send(&app, "POST", "/api/favorites/ghost", None, Some(&cookie)).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["code"], "not_found");
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn favorite_no_cookie_401() {
    let db = temp_db_path();
    let app = build(&db).await;
    let (status, _h, body) = send(&app, "POST", "/api/favorites/t1", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body["code"], "no_session");
    let _ = std::fs::remove_file(&db);
}

#[tokio::test]
async fn now_playing_reports_is_favorite() {
    let server = MockServer::start().await;
    mount_jellyfin_auth(&server, "u-1").await;
    Mock::given(method("GET"))
        .and(path("/Items/t1"))
        .respond_with(ResponseTemplate::new(200).set_body_json(with_favorite(
            audio_item(
                "t1",
                "Glass Harbour",
                "Vera Lune",
                "al1",
                "Slow Light",
                1_980_000_000,
                true,
            ),
            true,
        )))
        .mount(&server)
        .await;
    let db = temp_db_path();
    let app = build(&db).await;
    let cookie = login(&app, &server.uri()).await;

    let (status, _h, body) = send(&app, "GET", "/api/library/tracks/t1", None, Some(&cookie)).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["isFavorite"], true);
    let _ = std::fs::remove_file(&db);
}
