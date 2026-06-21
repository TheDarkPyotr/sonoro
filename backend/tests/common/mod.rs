//! Shared harness for `/api` contract + integration tests.
//!
//! Each test builds the real axum app over a temp SQLite session store and drives it via
//! `tower::ServiceExt::oneshot`, replaying the session cookie between requests. A
//! `wiremock` server stands in for Jellyfin.
#![allow(dead_code)]

use std::path::{Path, PathBuf};

use axum::Router;
use axum::body::Body;
use axum::http::{HeaderMap, Request, StatusCode};
use http_body_util::BodyExt;
use serde_json::Value;
use sonoro_backend::{build_app, session_layer};
use sqlx::sqlite::SqlitePoolOptions;
use tower::ServiceExt;
use tower_sessions_sqlx_store::SqliteStore;

/// A unique temp SQLite path (caller is responsible for keeping/removing it).
pub fn temp_db_path() -> PathBuf {
    let mut p = std::env::temp_dir();
    p.push(format!("sonoro-test-{}.db", uuid::Uuid::new_v4()));
    p
}

/// Build the real `/api` app over a SQLite store at `db_path` (cookie `Secure` off, as in dev).
pub async fn build(db_path: &Path) -> Router {
    let url = format!("sqlite://{}?mode=rwc", db_path.display());
    let pool = SqlitePoolOptions::new()
        .max_connections(5)
        .connect(&url)
        .await
        .expect("open sqlite");
    let store = SqliteStore::new(pool);
    store.migrate().await.expect("migrate session store");
    build_app(session_layer(store, false))
}

/// Send one request through the app. Returns (status, response headers, JSON body).
pub async fn send(
    router: &Router,
    method: &str,
    path: &str,
    body: Option<Value>,
    cookie: Option<&str>,
) -> (StatusCode, HeaderMap, Value) {
    let mut builder = Request::builder().method(method).uri(path);
    if let Some(c) = cookie {
        builder = builder.header("cookie", c);
    }
    let req = match body {
        Some(json) => builder
            .header("content-type", "application/json")
            .body(Body::from(json.to_string()))
            .unwrap(),
        None => builder.body(Body::empty()).unwrap(),
    };

    let res = router.clone().oneshot(req).await.expect("router responds");
    let status = res.status();
    let headers = res.headers().clone();
    let bytes = res.into_body().collect().await.unwrap().to_bytes();
    let value: Value = if bytes.is_empty() {
        Value::Null
    } else {
        serde_json::from_slice(&bytes).unwrap_or(Value::Null)
    };
    (status, headers, value)
}

/// Extract the `sonoro_session=<value>` pair from any `Set-Cookie` headers.
pub fn session_cookie(headers: &HeaderMap) -> Option<String> {
    for hv in headers.get_all("set-cookie") {
        let s = hv.to_str().ok()?;
        if s.starts_with("sonoro_session=") {
            let pair = s.split(';').next().unwrap_or(s);
            return Some(pair.to_string());
        }
    }
    None
}

// ---- Library-test fixtures (feature 002) ----------------------------------------

use serde_json::json;
use wiremock::matchers::{method, path, path_regex};
use wiremock::{Mock, MockServer, ResponseTemplate};

// ---- Feature 005 fixtures (favorites + lyrics) ----------------------------------

/// Attach `UserData.IsFavorite` to an item value (for `isFavorite` mapping tests).
pub fn with_favorite(mut item: Value, is_favorite: bool) -> Value {
    item["UserData"] = json!({ "IsFavorite": is_favorite });
    item
}

/// Attach `UserData.PlayCount` (preserving any existing UserData) for feature-008 top-tracks tests.
pub fn with_play_count(mut item: Value, play_count: i64) -> Value {
    if !item["UserData"].is_object() {
        item["UserData"] = json!({});
    }
    item["UserData"]["PlayCount"] = json!(play_count);
    item
}

/// Attach a non-empty `BackdropImageTags` array (drives the artist hero banner, feature 008).
pub fn with_backdrop(mut item: Value) -> Value {
    item["BackdropImageTags"] = json!(["backtag"]);
    item
}

/// Attach `Genres` to an item (artist About panel, feature 008).
pub fn with_genres(mut item: Value, genres: &[&str]) -> Value {
    item["Genres"] = json!(genres);
    item
}

/// Attach `ChildCount` (track count) to an item (album Single/EP/Album classification, feature 008).
pub fn with_child_count(mut item: Value, count: i32) -> Value {
    item["ChildCount"] = json!(count);
    item
}

/// Attach the album context (`ParentId` + `AlbumPrimaryImageTag`) to an Audio item, so a track
/// row can render its album cover (feature 008).
pub fn with_album(mut item: Value, album_id: &str, has_image: bool) -> Value {
    item["ParentId"] = json!(album_id);
    if has_image {
        item["AlbumPrimaryImageTag"] = json!("albtag");
    }
    item
}

/// Mount Jellyfin favorite set/unset (`POST`/`DELETE /Users/{user}/FavoriteItems/{id}`) → 204
/// for any item id.
pub async fn mount_favorite_endpoints(server: &MockServer, user_id: &str) {
    let re = format!(r"^/UserFavoriteItems/.+$");
    Mock::given(method("POST"))
        .and(path_regex(re.clone()))
        .respond_with(ResponseTemplate::new(204))
        .mount(server)
        .await;
    Mock::given(method("DELETE"))
        .and(path_regex(re))
        .respond_with(ResponseTemplate::new(204))
        .mount(server)
        .await;
}

/// Build a Jellyfin `GET /Audio/{id}/Lyrics` body. Each line is `(text, Some(start_ticks))`
/// for timed lyrics or `(text, None)` for plain.
pub fn lyrics_response(lines: Vec<(&str, Option<i64>)>) -> Value {
    let arr: Vec<Value> = lines
        .into_iter()
        .map(|(t, s)| {
            let mut o = json!({ "Text": t });
            if let Some(start) = s {
                o["Start"] = json!(start);
            }
            o
        })
        .collect();
    json!({ "Lyrics": arr })
}

/// Mount the minimal Jellyfin auth endpoints so `login` succeeds with `user_id`.
pub async fn mount_jellyfin_auth(server: &MockServer, user_id: &str) {
    Mock::given(method("GET"))
        .and(path("/System/Info/Public"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "Id": "srv-1", "ServerName": "Home", "Version": "10.10.0", "ProductName": "Jellyfin Server",
        })))
        .mount(server)
        .await;
    Mock::given(method("POST"))
        .and(path("/Users/AuthenticateByName"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "AccessToken": "tok", "User": { "Id": user_id, "Name": "alex" },
        })))
        .mount(server)
        .await;
}

/// Log in against the wiremock Jellyfin at `addr` and return the session cookie.
pub async fn login(app: &Router, addr: &str) -> String {
    let (status, headers, _b) = send(
        app,
        "POST",
        "/api/auth/login",
        Some(json!({ "address": addr, "username": "alex", "password": "pw" })),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "login should succeed");
    session_cookie(&headers).expect("login cookie")
}

/// A Jellyfin `MusicAlbum` item. `has_image` controls the `Primary` image tag.
pub fn album_item(
    id: &str,
    name: &str,
    artist_id: &str,
    artist: &str,
    year: i32,
    has_image: bool,
) -> Value {
    let mut v = json!({
        "Id": id, "Name": name, "Type": "MusicAlbum", "ProductionYear": year,
        "AlbumArtists": [{ "Id": artist_id, "Name": artist }],
    });
    if has_image {
        v["ImageTags"] = json!({ "Primary": "imgtag" });
    }
    v
}

/// A Jellyfin `MusicArtist` item.
pub fn artist_item(id: &str, name: &str, overview: Option<&str>, has_image: bool) -> Value {
    let mut v = json!({ "Id": id, "Name": name, "Type": "MusicArtist" });
    if let Some(o) = overview {
        v["Overview"] = json!(o);
    }
    if has_image {
        v["ImageTags"] = json!({ "Primary": "imgtag" });
    }
    v
}

/// A Jellyfin `Audio` track item. `ticks` are 100 ns units.
pub fn track_item(id: &str, name: &str, track_no: i32, disc_no: i32, ticks: i64) -> Value {
    json!({
        "Id": id, "Name": name, "Type": "Audio",
        "IndexNumber": track_no, "ParentIndexNumber": disc_no, "RunTimeTicks": ticks,
    })
}

/// Wrap items in a Jellyfin `QueryResult` envelope.
pub fn query_result(items: Vec<Value>, total: i64) -> Value {
    json!({ "Items": items, "TotalRecordCount": total })
}

/// A Jellyfin `Audio` item with album context (for now-playing metadata). `ticks` 100 ns.
pub fn audio_item(
    id: &str,
    name: &str,
    artist: &str,
    album_id: &str,
    album: &str,
    ticks: i64,
    has_album_image: bool,
) -> Value {
    let mut v = json!({
        "Id": id, "Name": name, "Type": "Audio", "RunTimeTicks": ticks,
        "Artists": [artist], "AlbumId": album_id, "Album": album,
    });
    if has_album_image {
        v["AlbumPrimaryImageTag"] = json!("albumtag");
    }
    v
}

// ---- Playlist-test fixtures (feature 004) ---------------------------------------

/// A Jellyfin `Playlist` container item (for the playlist list + detail metadata).
/// `child_count` is the track count; `overview` is the description.
pub fn playlist_container(
    id: &str,
    name: &str,
    child_count: Option<i32>,
    overview: Option<&str>,
    has_image: bool,
) -> Value {
    let mut v = json!({ "Id": id, "Name": name, "Type": "Playlist" });
    if let Some(c) = child_count {
        v["ChildCount"] = json!(c);
    }
    if let Some(o) = overview {
        v["Overview"] = json!(o);
    }
    if has_image {
        v["ImageTags"] = json!({ "Primary": "imgtag" });
    }
    v
}

/// An `Audio` entry inside a playlist (as returned by `GET /Playlists/{id}/Items`): a track
/// with album context plus its per-entry `PlaylistItemId`. `ticks` are 100 ns units.
#[allow(clippy::too_many_arguments)]
pub fn playlist_entry(
    id: &str,
    name: &str,
    artist: &str,
    album_id: &str,
    album: &str,
    ticks: i64,
    playlist_item_id: &str,
    has_album_image: bool,
) -> Value {
    let mut v = json!({
        "Id": id, "Name": name, "Type": "Audio", "RunTimeTicks": ticks,
        "Artists": [artist], "AlbumId": album_id, "Album": album,
        "PlaylistItemId": playlist_item_id,
    });
    if has_album_image {
        v["AlbumPrimaryImageTag"] = json!("albumtag");
    }
    v
}

/// Mount the Jellyfin `Sessions/Playing(/Progress|/Stopped)` reporting endpoints → 204.
pub async fn mount_playing_endpoints(server: &MockServer) {
    for p in [
        "/Sessions/Playing",
        "/Sessions/Playing/Progress",
        "/Sessions/Playing/Stopped",
    ] {
        Mock::given(method("POST"))
            .and(path(p))
            .respond_with(ResponseTemplate::new(204))
            .mount(server)
            .await;
    }
}
