//! Base Jellyfin HTTP client and `MediaBrowser` authorization header construction.

use std::time::Duration;

use crate::config::APP_VERSION;
use crate::error::AppError;

/// A Jellyfin client bound to a single server base URL.
#[derive(Clone)]
pub struct JellyfinClient {
    http: reqwest::Client,
    base_url: String,
}

impl JellyfinClient {
    /// Build a client for `base_url` (already normalized, no trailing slash).
    pub fn new(base_url: impl Into<String>) -> Self {
        let http = reqwest::Client::builder()
            // Surface failures within the SC-003 budget: a dead host fails on connect
            // (<5s), a slow-but-alive server within the overall request timeout.
            .timeout(Duration::from_secs(8))
            .connect_timeout(Duration::from_secs(4))
            .user_agent(format!("Sonoro/{APP_VERSION}"))
            .build()
            .expect("reqwest client builds");
        Self {
            http,
            base_url: base_url.into(),
        }
    }

    pub(crate) fn http(&self) -> &reqwest::Client {
        &self.http
    }

    pub(crate) fn url(&self, path: &str) -> String {
        format!("{}{}", self.base_url, path)
    }

    /// Build the `Authorization: MediaBrowser ...` header value Jellyfin expects.
    /// `token` is included only for authenticated calls.
    pub fn auth_header(device_id: &str, token: Option<&str>) -> String {
        let mut parts = format!(
            "MediaBrowser Client=\"Sonoro\", Device=\"Sonoro Web\", DeviceId=\"{device_id}\", Version=\"{APP_VERSION}\""
        );
        if let Some(t) = token {
            parts.push_str(&format!(", Token=\"{t}\""));
        }
        parts
    }
}

/// Generate a stable device id for a new session. Sent in the `MediaBrowser` auth
/// header and retained for the session's lifetime so `Sessions/Logout` revokes exactly
/// this token (data-model.md "User Session" → `device_id`).
pub fn new_device_id() -> String {
    uuid::Uuid::new_v4().to_string()
}

/// Classify a reqwest transport error as "couldn't reach the server".
pub(crate) fn transport_error(e: reqwest::Error) -> AppError {
    tracing::debug!(error = %e, "jellyfin transport error");
    if e.is_connect() || e.is_timeout() || e.is_request() {
        AppError::ServerUnreachable
    } else {
        AppError::Upstream(e.to_string())
    }
}
