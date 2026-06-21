//! Runtime configuration, loaded from the environment.

use std::net::SocketAddr;

/// Application version reported to Jellyfin in the `MediaBrowser` auth header.
pub const APP_VERSION: &str = env!("CARGO_PKG_VERSION");

/// Cookie name for the opaque session reference held by the browser.
pub const SESSION_COOKIE_NAME: &str = "sonoro_session";

#[derive(Debug, Clone)]
pub struct Config {
    /// Address the HTTP server binds to (`SONORO_BIND`, default `127.0.0.1:8787`).
    pub bind: SocketAddr,
    /// SQLite database path for the session store (`SONORO_DB`, default `./sonoro.db`).
    pub db_path: String,
    /// Whether to set the `Secure` attribute on the session cookie
    /// (`SONORO_COOKIE_SECURE`, default `false` — set `true` when served over HTTPS).
    pub cookie_secure: bool,
    /// Optional base64 key (32 bytes, AES-256) used to encrypt the Jellyfin token at
    /// rest (`SONORO_TOKEN_KEY`). Defense in depth; the token is server-side regardless.
    pub token_key: Option<String>,
    /// Optional dev CORS origin to allow with credentials (`SONORO_DEV_ORIGIN`).
    pub dev_origin: Option<String>,
}

impl Config {
    pub fn from_env() -> anyhow::Result<Self> {
        let bind = std::env::var("SONORO_BIND")
            .unwrap_or_else(|_| "127.0.0.1:8787".to_string())
            .parse()
            .map_err(|e| anyhow::anyhow!("invalid SONORO_BIND: {e}"))?;

        let db_path = std::env::var("SONORO_DB").unwrap_or_else(|_| "./sonoro.db".to_string());

        let cookie_secure = std::env::var("SONORO_COOKIE_SECURE")
            .map(|v| matches!(v.as_str(), "1" | "true" | "TRUE" | "yes"))
            .unwrap_or(false);

        let token_key = std::env::var("SONORO_TOKEN_KEY")
            .ok()
            .filter(|s| !s.is_empty());
        let dev_origin = std::env::var("SONORO_DEV_ORIGIN")
            .ok()
            .filter(|s| !s.is_empty());

        Ok(Self {
            bind,
            db_path,
            cookie_secure,
            token_key,
            dev_origin,
        })
    }

    /// SQLite connection URL with create-if-missing semantics.
    pub fn db_url(&self) -> String {
        format!("sqlite://{}?mode=rwc", self.db_path)
    }
}
