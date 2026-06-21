//! Sonoro backend library — the sole Jellyfin API client and the `/api` app.
//!
//! Exposed so both the binary (`main.rs`) and integration tests in `tests/` build the
//! exact same router and session layer.

pub mod config;
pub mod error;
pub mod jellyfin;
pub mod routes;
pub mod session;

use axum::Router;
use tower_http::trace::TraceLayer;
use tower_sessions::cookie::SameSite;
use tower_sessions::{Expiry, SessionManagerLayer, SessionStore};

use crate::config::SESSION_COOKIE_NAME;

/// Build the configured session layer: an opaque, httpOnly cookie; `SameSite=Lax`;
/// `Secure` when served over HTTPS.
pub fn session_layer<S>(store: S, cookie_secure: bool) -> SessionManagerLayer<S>
where
    S: SessionStore + Clone,
{
    SessionManagerLayer::new(store)
        .with_name(SESSION_COOKIE_NAME)
        .with_http_only(true)
        .with_same_site(SameSite::Lax)
        .with_secure(cookie_secure)
        .with_path("/".to_string())
        .with_expiry(Expiry::OnInactivity(time::Duration::days(30)))
}

/// Build the `/api` application with the given session layer applied.
pub fn build_app<S>(session_layer: SessionManagerLayer<S>) -> Router
where
    S: SessionStore + Clone,
{
    Router::new()
        .nest("/api", routes::api_router())
        .layer(session_layer)
        .layer(TraceLayer::new_for_http())
}
