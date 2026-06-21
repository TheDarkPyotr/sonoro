//! Sonoro backend — the sole Jellyfin API client and session authority
//! (Constitution Principle VI). The browser talks only to this `/api` surface.

use std::time::Duration;

use anyhow::Context;
use axum::http::{HeaderValue, Method, header};
use sonoro_backend::config::Config;
use sonoro_backend::{build_app, session_layer};
use sqlx::sqlite::SqlitePoolOptions;
use tokio::net::TcpListener;
use tower_http::cors::CorsLayer;
use tower_sessions_sqlx_store::SqliteStore;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    init_tracing();

    let config = Config::from_env().context("loading configuration")?;

    // Defense in depth: encrypt the Jellyfin token at rest when a key is configured.
    sonoro_backend::session::init_token_encryption(config.token_key.as_deref())
        .context("initializing token encryption")?;

    // SQLite-backed session store (survives restarts → SC-002).
    let pool = SqlitePoolOptions::new()
        .max_connections(5)
        .acquire_timeout(Duration::from_secs(5))
        .connect(&config.db_url())
        .await
        .context("opening SQLite session store")?;

    let store = SqliteStore::new(pool);
    store
        .migrate()
        .await
        .context("running session store migrations")?;

    let mut app = build_app(session_layer(store, config.cookie_secure));

    // Optional cross-origin dev support (normally unneeded — Vite proxies /api).
    if let Some(origin) = &config.dev_origin {
        let origin: HeaderValue = origin.parse().context("invalid SONORO_DEV_ORIGIN")?;
        app = app.layer(
            CorsLayer::new()
                .allow_origin(origin)
                .allow_credentials(true)
                .allow_methods([Method::GET, Method::POST, Method::DELETE])
                .allow_headers([header::CONTENT_TYPE]),
        );
    }

    let listener = TcpListener::bind(config.bind)
        .await
        .with_context(|| format!("binding {}", config.bind))?;
    tracing::info!(addr = %config.bind, "sonoro backend listening");
    axum::serve(listener, app).await.context("server error")?;
    Ok(())
}

fn init_tracing() {
    use tracing_subscriber::EnvFilter;
    let filter = EnvFilter::try_from_default_env().unwrap_or_else(|_| "sonoro=info,warn".into());
    tracing_subscriber::fmt()
        .with_env_filter(filter)
        .with_target(false)
        .init();
}
