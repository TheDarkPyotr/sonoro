//! Server reachability + compatibility probe.

use crate::error::AppError;
use crate::jellyfin::client::{JellyfinClient, transport_error};
use crate::jellyfin::models::PublicSystemInfo;

/// Minimum supported Jellyfin version (research.md decision).
pub const MIN_MAJOR: u32 = 10;
pub const MIN_MINOR: u32 = 8;

/// Probe `GET /System/Info/Public` to confirm the address is a reachable, compatible
/// Jellyfin server. Returns the parsed info on success.
pub async fn fetch_public_info(client: &JellyfinClient) -> Result<PublicSystemInfo, AppError> {
    let resp = client
        .http()
        .get(client.url("/System/Info/Public"))
        .send()
        .await
        .map_err(transport_error)?;

    if !resp.status().is_success() {
        return Err(AppError::NotJellyfin);
    }

    let info: PublicSystemInfo = resp.json().await.map_err(|_| AppError::NotJellyfin)?;

    // A Jellyfin-shaped payload has at least an Id and a Version.
    if info.id.as_deref().unwrap_or("").is_empty()
        || info.version.as_deref().unwrap_or("").is_empty()
    {
        return Err(AppError::NotJellyfin);
    }

    let version = info.version.clone().unwrap_or_default();
    if !version_is_compatible(&version) {
        return Err(AppError::IncompatibleVersion(version));
    }

    Ok(info)
}

/// True when `version` (`major.minor.patch`) is >= the minimum supported version.
pub fn version_is_compatible(version: &str) -> bool {
    let mut parts = version
        .split('.')
        .map(|p| p.trim().parse::<u32>().unwrap_or(0));
    let major = parts.next().unwrap_or(0);
    let minor = parts.next().unwrap_or(0);
    (major, minor) >= (MIN_MAJOR, MIN_MINOR)
}

#[cfg(test)]
mod tests {
    use super::version_is_compatible;

    #[test]
    fn version_floor() {
        assert!(version_is_compatible("10.8.0"));
        assert!(version_is_compatible("10.10.3"));
        assert!(version_is_compatible("11.0.0"));
        assert!(!version_is_compatible("10.7.7"));
        assert!(!version_is_compatible("9.9.9"));
        assert!(!version_is_compatible("garbage"));
    }
}
