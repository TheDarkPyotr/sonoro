//! `POST /api/server/verify` — confirm an address is a reachable, compatible Jellyfin
//! server (FR-001, FR-002, FR-011).

use axum::Json;
use serde::{Deserialize, Serialize};
use tower_sessions::Session;

use crate::error::AppError;
use crate::jellyfin::JellyfinClient;
use crate::jellyfin::system::fetch_public_info;
use crate::session::{ServerConnection, set_pending_connection};

#[derive(Deserialize)]
pub struct VerifyRequest {
    #[serde(default)]
    pub address: String,
}

/// The verified server returned to the browser (no secrets). Matches `VerifiedServer`
/// in contracts/openapi.yaml.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VerifiedServer {
    pub base_url: String,
    pub server_id: String,
    pub server_name: String,
    pub version: String,
}

impl From<ServerConnection> for VerifiedServer {
    fn from(c: ServerConnection) -> Self {
        Self {
            base_url: c.base_url,
            server_id: c.server_id,
            server_name: c.server_name,
            version: c.version,
        }
    }
}

pub async fn verify(
    session: Session,
    Json(req): Json<VerifyRequest>,
) -> Result<Json<VerifiedServer>, AppError> {
    let conn = verify_address(&req.address).await?;
    // Remember the verified server so the subsequent login can reuse it (FR-003).
    set_pending_connection(&session, &conn).await?;
    Ok(Json(conn.into()))
}

/// Normalize the address and probe it, returning a verified `ServerConnection`.
///
/// Normalization (research.md §6): trim; if no scheme, try `https://` then fall back to
/// `http://`; accept an explicit scheme as-is; strip trailing slashes; preserve an
/// explicit port. Syntactically invalid input is rejected before any network call.
pub async fn verify_address(raw: &str) -> Result<ServerConnection, AppError> {
    let raw = raw.trim();
    if raw.is_empty() {
        return Err(AppError::MissingField("server address"));
    }

    let candidates = candidate_urls(raw)?;
    let mut last_err = AppError::ServerUnreachable;

    for base_url in candidates {
        let client = JellyfinClient::new(base_url.clone());
        match fetch_public_info(&client).await {
            Ok(info) => {
                return Ok(ServerConnection {
                    raw_address: raw.to_string(),
                    base_url,
                    server_id: info.id.unwrap_or_default(),
                    server_name: info.server_name.unwrap_or_else(|| "Jellyfin".to_string()),
                    version: info.version.unwrap_or_default(),
                });
            }
            // A reachable-but-wrong server is a definitive answer — don't mask it by
            // falling back to the http:// candidate.
            Err(e @ (AppError::NotJellyfin | AppError::IncompatibleVersion(_))) => return Err(e),
            // Unreachable/upstream: try the next candidate (e.g. http after https).
            Err(e) => last_err = e,
        }
    }

    Err(last_err)
}

/// Build the ordered list of candidate base URLs to probe.
fn candidate_urls(raw: &str) -> Result<Vec<String>, AppError> {
    let has_scheme = raw.starts_with("http://") || raw.starts_with("https://");
    let inputs = if has_scheme {
        vec![raw.to_string()]
    } else {
        vec![format!("https://{raw}"), format!("http://{raw}")]
    };

    let mut out = Vec::with_capacity(inputs.len());
    for input in inputs {
        let url = url::Url::parse(&input).map_err(|_| AppError::MalformedAddress)?;
        let host_ok = url.host_str().is_some_and(|h| !h.is_empty());
        if !matches!(url.scheme(), "http" | "https") || !host_ok {
            return Err(AppError::MalformedAddress);
        }
        out.push(normalize(&url));
    }
    Ok(out)
}

/// Reconstruct `scheme://host[:port][/path]` with any trailing slash stripped.
fn normalize(url: &url::Url) -> String {
    let mut s = format!("{}://{}", url.scheme(), url.host_str().unwrap_or_default());
    if let Some(port) = url.port() {
        s.push(':');
        s.push_str(&port.to_string());
    }
    s.push_str(url.path().trim_end_matches('/'));
    s
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_empty_and_malformed() {
        assert!(matches!(
            candidate_urls("http://"),
            Err(AppError::MalformedAddress)
        ));
        assert!(matches!(
            candidate_urls("not a url"),
            Err(AppError::MalformedAddress)
        ));
    }

    #[test]
    fn scheme_omitted_tries_https_then_http() {
        let c = candidate_urls("media.home.lan:8096").unwrap();
        assert_eq!(
            c,
            vec!["https://media.home.lan:8096", "http://media.home.lan:8096"]
        );
    }

    #[test]
    fn explicit_scheme_is_single_candidate_and_trailing_slash_stripped() {
        let c = candidate_urls("http://media.home.lan/").unwrap();
        assert_eq!(c, vec!["http://media.home.lan"]);
    }

    #[test]
    fn subpath_is_preserved() {
        let c = candidate_urls("https://example.com/jellyfin/").unwrap();
        assert_eq!(c, vec!["https://example.com/jellyfin"]);
    }
}
