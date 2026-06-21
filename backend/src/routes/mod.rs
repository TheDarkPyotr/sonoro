//! `/api` router assembly. All routes here are mounted under `/api` by `main.rs`.

pub mod auth;
pub mod favorites;
pub mod library;
pub mod playback;
pub mod playlists;
pub mod server;

use axum::Router;
use axum::routing::{get, post};

/// Build the `/api` router (the frontend ↔ backend contract; see
/// contracts/openapi.yaml).
pub fn api_router() -> Router {
    Router::new()
        .route("/health", get(health))
        .route("/server/verify", post(server::verify))
        .route("/auth/login", post(auth::login))
        .route("/auth/session", get(auth::session).delete(auth::logout))
        // Feature 002 — read-only library browsing + cover-art proxy.
        .route("/library/albums", get(library::albums))
        .route("/library/albums/{id}", get(library::album))
        .route("/library/artists", get(library::artists))
        .route("/library/artists/{id}", get(library::artist))
        // Feature 008 — artist-page section endpoints (loaded progressively by the frontend).
        .route("/library/artists/{id}/top-tracks", get(library::artist_top_tracks))
        .route("/library/artists/{id}/similar", get(library::artist_similar))
        .route("/library/artists/{id}/appears-on", get(library::artist_appears_on))
        .route("/library/genres", get(library::genres))
        .route("/images/{id}", get(library::image))
        // Feature 003 — audio streaming + now-playing metadata + playback reporting.
        .route("/stream/{id}", get(playback::stream))
        .route("/library/tracks/{id}", get(playback::track))
        .route("/playback/report", post(playback::report))
        // Feature 004 — playlist CRUD + item operations + editor search.
        .route("/library/tracks", get(playlists::search_tracks))
        .route("/search", get(library::search))
        .route("/playlists", get(playlists::list).post(playlists::create))
        .route(
            "/playlists/{id}",
            get(playlists::get)
                .patch(playlists::update)
                .delete(playlists::delete),
        )
        .route(
            "/playlists/{id}/items",
            post(playlists::add_items).delete(playlists::remove_items),
        )
        .route(
            "/playlists/{id}/items/{playlistItemId}/move",
            post(playlists::move_item),
        )
        // Feature 005 — favorites (like) toggle + track lyrics.
        // `/favorites/tracks` (the Liked Songs list) is registered before `/favorites/{id}`
        // so the literal segment is matched ahead of the id capture.
        .route("/favorites/tracks", get(favorites::list_tracks))
        .route(
            "/favorites/{id}",
            post(favorites::add).delete(favorites::remove),
        )
        .route("/library/tracks/{id}/lyrics", get(playback::lyrics))
}

/// Liveness probe.
async fn health() -> &'static str {
    "ok"
}
