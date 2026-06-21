//! Session layer wiring and the server-side session data model.
//!
//! All sensitive state — most importantly the Jellyfin access token — lives here,
//! server-side, inside the `tower-sessions` SQLite store. The browser only ever holds
//! the opaque session cookie (Constitution Principle VI; data-model.md "User Session").

use std::sync::OnceLock;

use aes_gcm::aead::{Aead, AeadCore, KeyInit, OsRng};
use aes_gcm::{Aes256Gcm, Key, Nonce};
use base64::Engine;
use base64::engine::general_purpose::STANDARD as B64;
use serde::{Deserialize, Serialize};
use tower_sessions::Session;

use crate::error::AppError;

/// Session-record keys.
const PENDING_KEY: &str = "pending_connection";
const DATA_KEY: &str = "data";

/// Marker prefix for an encrypted token value at rest.
const ENC_PREFIX: &str = "enc:";

/// Process-wide token cipher, initialized once at startup from `SONORO_TOKEN_KEY`.
/// `None` (no key configured) means tokens are stored as-is — they are server-side
/// regardless; encryption is defense in depth (FR-010, T037).
static TOKEN_CIPHER: OnceLock<Option<Aes256Gcm>> = OnceLock::new();

/// Configure at-rest token encryption. Call once at startup. The key must be base64 for
/// exactly 32 bytes (AES-256). A missing/empty key disables encryption.
pub fn init_token_encryption(key_b64: Option<&str>) -> anyhow::Result<()> {
    let cipher = match key_b64 {
        Some(k) if !k.is_empty() => {
            let bytes = B64
                .decode(k)
                .map_err(|_| anyhow::anyhow!("SONORO_TOKEN_KEY is not valid base64"))?;
            if bytes.len() != 32 {
                anyhow::bail!(
                    "SONORO_TOKEN_KEY must decode to 32 bytes (got {})",
                    bytes.len()
                );
            }
            Some(Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(&bytes)))
        }
        _ => None,
    };
    let _ = TOKEN_CIPHER.set(cipher);
    Ok(())
}

/// Encrypt a token for storage. Returns the plaintext unchanged when no key is configured.
fn encrypt_token(plain: &str) -> String {
    let Some(Some(cipher)) = TOKEN_CIPHER.get() else {
        return plain.to_string();
    };
    let nonce = Aes256Gcm::generate_nonce(&mut OsRng);
    match cipher.encrypt(&nonce, plain.as_bytes()) {
        Ok(ct) => {
            let mut blob = nonce.to_vec();
            blob.extend_from_slice(&ct);
            format!("{ENC_PREFIX}{}", B64.encode(blob))
        }
        // Encryption should not fail; fall back to plaintext rather than lose the session.
        Err(_) => plain.to_string(),
    }
}

/// Decrypt a stored token. Plaintext (un-prefixed) values pass through for backward
/// compatibility. Returns `None` if a ciphertext can't be decrypted (corrupt / rotated key).
fn decrypt_token(stored: &str) -> Option<String> {
    let Some(rest) = stored.strip_prefix(ENC_PREFIX) else {
        return Some(stored.to_string());
    };
    let cipher = TOKEN_CIPHER.get()?.as_ref()?;
    let blob = B64.decode(rest).ok()?;
    if blob.len() < 12 {
        return None;
    }
    let (nonce_bytes, ct) = blob.split_at(12);
    let nonce = Nonce::from_slice(nonce_bytes);
    let plain = cipher.decrypt(nonce, ct).ok()?;
    String::from_utf8(plain).ok()
}

/// A verified Jellyfin server connection (data-model.md "Server Connection").
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ServerConnection {
    /// Exactly what the user typed (for re-display / "Change server").
    pub raw_address: String,
    /// Normalized address actually used for requests (no trailing slash).
    pub base_url: String,
    pub server_id: String,
    pub server_name: String,
    pub version: String,
}

/// The authenticated session, held server-side (data-model.md "User Session").
///
/// `jellyfin_token` is NEVER serialized to the browser and NEVER logged.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionData {
    pub jellyfin_token: String,
    pub jellyfin_user_id: String,
    pub username: String,
    /// Stable id sent in the `MediaBrowser` auth header so `Sessions/Logout` can
    /// revoke exactly this token.
    pub device_id: String,
    pub connection: ServerConnection,
}

impl SessionData {
    /// Persist the authenticated session and drop any pending pre-auth connection. The
    /// Jellyfin token is encrypted at rest when a key is configured (FR-010).
    pub async fn store(mut self, session: &Session) -> Result<(), AppError> {
        self.jellyfin_token = encrypt_token(&self.jellyfin_token);
        session
            .insert(DATA_KEY, &self)
            .await
            .map_err(session_error)?;
        session
            .remove::<ServerConnection>(PENDING_KEY)
            .await
            .map_err(session_error)?;
        Ok(())
    }

    /// Load the authenticated session, if one exists. A stored token that can't be
    /// decrypted (corrupt / rotated key) is treated as no session, forcing re-auth.
    pub async fn load(session: &Session) -> Result<Option<SessionData>, AppError> {
        let Some(mut data): Option<SessionData> =
            session.get(DATA_KEY).await.map_err(session_error)?
        else {
            return Ok(None);
        };
        match decrypt_token(&data.jellyfin_token) {
            Some(token) => {
                data.jellyfin_token = token;
                Ok(Some(data))
            }
            None => {
                tracing::warn!(
                    "stored session token could not be decrypted; treating as no session"
                );
                Ok(None)
            }
        }
    }
}

/// Remember a freshly verified server before sign-in so login can reuse it
/// without re-probing (FR-002 → FR-003).
pub async fn set_pending_connection(
    session: &Session,
    conn: &ServerConnection,
) -> Result<(), AppError> {
    session
        .insert(PENDING_KEY, conn)
        .await
        .map_err(session_error)
}

/// The server verified earlier in this session, if any.
pub async fn pending_connection(session: &Session) -> Result<Option<ServerConnection>, AppError> {
    session.get(PENDING_KEY).await.map_err(session_error)
}

/// Map a session-store failure to a safe internal error.
pub(crate) fn session_error(e: tower_sessions::session::Error) -> AppError {
    AppError::Internal(format!("session store: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn token_encryption_roundtrip() {
        let key = B64.encode([7u8; 32]);
        init_token_encryption(Some(&key)).unwrap();

        let enc = encrypt_token("super-secret-token");
        assert!(
            enc.starts_with(ENC_PREFIX),
            "stored token must be marked encrypted"
        );
        assert!(
            !enc.contains("super-secret-token"),
            "plaintext must not appear at rest"
        );
        assert_eq!(decrypt_token(&enc), Some("super-secret-token".to_string()));

        // Legacy/plaintext values pass through unchanged.
        assert_eq!(decrypt_token("plain"), Some("plain".to_string()));
        // Corrupt ciphertext is rejected (forces re-auth).
        assert_eq!(decrypt_token("enc:not-base64!!"), None);
    }
}
