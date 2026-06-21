//! Serde models for the subset of the Jellyfin API used by this feature.

use serde::{Deserialize, Serialize};

/// Response from `GET /System/Info/Public`.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "PascalCase")]
pub struct PublicSystemInfo {
    pub id: Option<String>,
    pub server_name: Option<String>,
    pub version: Option<String>,
}

/// Response from `POST /Users/AuthenticateByName`.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "PascalCase")]
pub struct AuthResult {
    pub access_token: String,
    pub user: JellyfinUser,
}

/// A Jellyfin user — the only identity object surfaced to the browser (no secrets).
#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "PascalCase")]
pub struct JellyfinUser {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub primary_image_tag: Option<String>,
}

/// A minimal album-artist reference as it appears on a `BaseItem`.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "PascalCase")]
pub struct NameIdPair {
    pub id: String,
    pub name: String,
}

/// The image tags carried by a `BaseItem` (we only need `Primary`).
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "PascalCase")]
pub struct ImageTags {
    #[serde(default)]
    pub primary: Option<String>,
}

/// A Jellyfin library item — album, artist, or audio track. Only the fields Sonoro
/// renders are deserialized; everything else is ignored (keeps payloads cheap and the
/// model resilient to upstream additions).
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "PascalCase")]
pub struct BaseItem {
    pub id: String,
    #[serde(default)]
    pub name: Option<String>,
    /// Jellyfin item kind (`MusicArtist`, `MusicAlbum`, `Audio`, …). Used to filter the mixed
    /// results from `/Items/{id}/Similar` down to artists (feature 008).
    #[serde(rename = "Type", default)]
    pub item_type: Option<String>,
    #[serde(default)]
    pub album_artists: Vec<NameIdPair>,
    #[serde(default)]
    pub production_year: Option<i32>,
    #[serde(default)]
    pub index_number: Option<i32>,
    #[serde(default)]
    pub parent_index_number: Option<i32>,
    #[serde(default)]
    pub run_time_ticks: Option<i64>,
    #[serde(default)]
    pub overview: Option<String>,
    #[serde(default)]
    pub artists: Vec<String>,
    #[serde(default)]
    pub image_tags: ImageTags,
    /// Backdrop image tags (Jellyfin `BackdropImageTags`) — used for the artist hero banner
    /// (feature 008); non-empty means a `Backdrop` image is available via the image proxy.
    #[serde(default)]
    pub backdrop_image_tags: Vec<String>,
    /// For `Audio` items: the parent album (for now-playing metadata + cover art).
    #[serde(default)]
    pub album_id: Option<String>,
    #[serde(default)]
    pub album: Option<String>,
    #[serde(default)]
    pub album_primary_image_tag: Option<String>,
    /// For audio items: the containing album item. Prefer this over `AlbumId` for navigation and art,
    /// because Jellyfin can report a stale grouped `AlbumId` for some tracks.
    #[serde(default)]
    pub parent_id: Option<String>,
    /// For items returned by `GET /Playlists/{id}/Items`: the entry's identity within the
    /// playlist (distinct from `id`), used to remove/move that specific entry (feature 004).
    #[serde(default)]
    pub playlist_item_id: Option<String>,
    /// For `Playlist`/container items: the number of children (track count in playlist lists).
    #[serde(default)]
    pub child_count: Option<i32>,
    /// Per-user data for this item — currently just the favorite flag (feature 005).
    #[serde(default)]
    pub user_data: Option<UserData>,
    #[serde(default)]
    pub genres: Vec<String>,
}

/// Per-user state Jellyfin attaches to an item (`UserData`): the favorite flag (feature 005) and
/// the per-user play count (feature 008, used to rank/label an artist's popular tracks).
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "PascalCase")]
pub struct UserData {
    #[serde(default)]
    pub is_favorite: bool,
    #[serde(default)]
    pub play_count: Option<i64>,
}

/// One line of a track's lyrics from `GET /Audio/{id}/Lyrics`. `start` is in 100 ns ticks
/// and absent for plain (untimed) lyrics (feature 005).
#[derive(Debug, Deserialize)]
#[serde(rename_all = "PascalCase")]
pub struct LyricDto {
    #[serde(default, alias = "text")]
    pub text: String,
    #[serde(default, alias = "start", deserialize_with = "deserialize_lyric_start")]
    pub start: Option<i64>,
}

/// Response from `GET /Audio/{id}/Lyrics`.
///
/// Jellyfin has returned both `{ "Lyrics": [...] }` and raw `[...]` lyric payloads across
/// versions and clients. Accept both so the UI only shows the no-lyrics state for genuinely
/// empty lyrics, not for a shape/timestamp variant we can parse.
#[derive(Debug)]
pub struct LyricsResponse {
    pub lyrics: Vec<LyricDto>,
}

impl<'de> Deserialize<'de> for LyricsResponse {
    fn deserialize<D>(deserializer: D) -> Result<Self, D::Error>
    where
        D: serde::Deserializer<'de>,
    {
        let value = serde_json::Value::deserialize(deserializer)?;
        let lyrics_value = match value {
            serde_json::Value::Array(_) => value,
            serde_json::Value::Object(mut map) => map
                .remove("Lyrics")
                .or_else(|| map.remove("lyrics"))
                .unwrap_or_else(|| serde_json::Value::Array(Vec::new())),
            _ => serde_json::Value::Array(Vec::new()),
        };
        let lyrics = serde_json::from_value(lyrics_value).map_err(serde::de::Error::custom)?;
        Ok(Self { lyrics })
    }
}

fn deserialize_lyric_start<'de, D>(deserializer: D) -> Result<Option<i64>, D::Error>
where
    D: serde::Deserializer<'de>,
{
    let value = Option::<serde_json::Value>::deserialize(deserializer)?;
    let Some(value) = value else {
        return Ok(None);
    };

    match value {
        serde_json::Value::Null => Ok(None),
        serde_json::Value::Number(n) => n
            .as_i64()
            .map(Some)
            .ok_or_else(|| serde::de::Error::custom("lyric start must be an integer")),
        serde_json::Value::String(s) => parse_lyric_start(&s)
            .map(Some)
            .ok_or_else(|| serde::de::Error::custom("invalid lyric start timestamp")),
        _ => Err(serde::de::Error::custom("invalid lyric start value")),
    }
}

fn parse_lyric_start(value: &str) -> Option<i64> {
    if let Ok(ticks) = value.parse::<i64>() {
        return Some(ticks);
    }

    let mut total_ms = 0_f64;
    for part in value.split(':') {
        total_ms = (total_ms * 60_f64) + part.parse::<f64>().ok()?;
    }
    Some((total_ms * 1000_f64 * 10_000_f64).round() as i64)
}

/// Response from `POST /Playlists` (feature 004) — the new playlist's id.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "PascalCase")]
pub struct CreatePlaylistResult {
    pub id: String,
}

/// A paged Jellyfin query result (`/Items`, `/Artists`, …).
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "PascalCase")]
pub struct QueryResult {
    #[serde(default)]
    pub items: Vec<BaseItem>,
    #[serde(default)]
    pub total_record_count: i64,
}
