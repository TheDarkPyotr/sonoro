//! Read-only Jellyfin library calls: list albums/artists, fetch one album/artist with
//! its children, and proxy cover-art bytes. This is the ONLY place these Jellyfin
//! endpoints are called (Constitution Principle VI); the frontend reaches them only
//! through `/api/library` + `/api/images`.

use serde::de::DeserializeOwned;

use crate::error::AppError;
use crate::jellyfin::client::{JellyfinClient, transport_error};
use crate::jellyfin::models::{BaseItem, QueryResult};

/// Fields requested on item queries — only what Sonoro renders, to keep payloads small.
const ITEM_FIELDS: &str = "PrimaryImageAspectRatio,ProductionYear";
const TRACK_FIELDS: &str = "RunTimeTicks,AlbumPrimaryImageTag,AlbumArtists,ParentId";
/// Album fields plus `ChildCount` (track count) — drives the artist-page discography's
/// Single/EP/Album classification (feature 008).
const ALBUM_WITH_COUNT_FIELDS: &str = "PrimaryImageAspectRatio,ProductionYear,ChildCount";

/// Authenticated GET against Jellyfin that deserializes the JSON body into `T`.
/// Maps a 404 to `NotFound` and other non-success statuses to `Upstream`.
async fn get_json<T: DeserializeOwned>(
    client: &JellyfinClient,
    device_id: &str,
    token: &str,
    path: &str,
    query: &[(&str, &str)],
) -> Result<T, AppError> {
    let url = client.url(path);
    tracing::debug!(url = %url, query = ?query, "get_json: request URL");
    
    let resp = client
        .http()
        .get(url)
        .header(
            "Authorization",
            JellyfinClient::auth_header(device_id, Some(token)),
        )
        .query(query)
        .send()
        .await
        .map_err(transport_error)?;

    match resp.status() {
        s if s.is_success() => {
            let body = resp.text().await.map_err(|e| AppError::Upstream(e.to_string()))?;
            tracing::debug!(body = %body, "get_json success body");
            serde_json::from_str::<T>(&body).map_err(|e| AppError::Upstream(e.to_string()))
        }
        reqwest::StatusCode::NOT_FOUND => Err(AppError::NotFound),
        reqwest::StatusCode::UNAUTHORIZED | reqwest::StatusCode::FORBIDDEN => {
            // The stored token was rejected — surface as invalid so the caller can
            // purge the session (consistent with auth::current_user).
            Err(AppError::InvalidCredentials)
        }
        other => Err(AppError::Upstream(format!("{path}: {other}"))),
    }
}

/// Maps a frontend `sort` value (feature 007 Home discovery rows) to Jellyfin sort/filter
/// query params. Unknown values — and the date-based sorts when `allow_dates` is false
/// (artists have no DateCreated/PremiereDate semantics here) — fall back to `SortName`
/// ascending, so the parameter can never forward an arbitrary string to Jellyfin and the
/// pre-007 default behavior is preserved when `sort` is absent.
fn sort_params(sort: &str, allow_dates: bool) -> Vec<(&'static str, &'static str)> {
    match sort {
        // Re-randomized per request → "Explore from your library" / "Recommended artists"
        // and the rotating spotlight (FR-003, FR-005).
        "random" => vec![("SortBy", "Random")],
        // Play-history driven; `IsPlayed` keeps the row empty on a fresh server so it hides
        // rather than showing zero-play filler (FR-003, FR-011).
        "mostPlayed" => vec![
            ("SortBy", "PlayCount"),
            ("SortOrder", "Descending"),
            ("Filters", "IsPlayed"),
        ],
        "newlyAdded" if allow_dates => {
            vec![("SortBy", "DateCreated"), ("SortOrder", "Descending")]
        }
        "recentlyReleased" if allow_dates => vec![
            ("SortBy", "PremiereDate,ProductionYear"),
            ("SortOrder", "Descending"),
        ],
        _ => vec![("SortBy", "SortName"), ("SortOrder", "Ascending")],
    }
}

/// `GET /Users/{userId}/Items` — albums, paged, in the order named by `sort` (FR-001, and
/// the distinct Home rows of feature 007). `sort` defaults to `name` (SortName ascending).
pub async fn list_albums(
    client: &JellyfinClient,
    device_id: &str,
    token: &str,
    user_id: &str,
    limit: u32,
    offset: u32,
    sort: &str,
) -> Result<QueryResult, AppError> {
    let (limit, offset) = (limit.to_string(), offset.to_string());
    let mut query: Vec<(&str, &str)> = vec![
        ("userId", user_id),
        ("IncludeItemTypes", "MusicAlbum"),
        ("Recursive", "true"),
    ];
    query.extend(sort_params(sort, true));
    query.push(("Fields", ITEM_FIELDS));
    query.push(("Limit", &limit));
    query.push(("StartIndex", &offset));
    get_json(client, device_id, token, "/Items", &query).await
}

/// `GET /Artists/AlbumArtists` — album-artists, paged, in the order named by `sort` (FR-002).
/// Only `name`/`random`/`mostPlayed` are meaningful for artists; other values fall back to
/// `name`.
pub async fn list_artists(
    client: &JellyfinClient,
    device_id: &str,
    token: &str,
    user_id: &str,
    limit: u32,
    offset: u32,
    sort: &str,
) -> Result<QueryResult, AppError> {
    let (limit, offset) = (limit.to_string(), offset.to_string());
    let mut query: Vec<(&str, &str)> = vec![("userId", user_id)];
    query.extend(sort_params(sort, false));
    query.push(("Fields", ITEM_FIELDS));
    query.push(("Limit", &limit));
    query.push(("StartIndex", &offset));
    get_json(client, device_id, token, "/Artists/AlbumArtists", &query).await
}

/// `GET /Users/{userId}/Items/{id}` — a single item's metadata. 404 → `NotFound`.
pub async fn item(
    client: &JellyfinClient,
    device_id: &str,
    token: &str,
    user_id: &str,
    id: &str,
) -> Result<BaseItem, AppError> {
    get_json(
        client,
        device_id,
        token,
        &format!("/Items/{id}"),
        &[("userId", user_id)],
    )
    .await
}

/// `GET /Users/{userId}/Items?ParentId={albumId}` — an album's tracks, ordered by
/// disc, then track number, then name (FR-003, SC-003).
pub async fn album_tracks(
    client: &JellyfinClient,
    device_id: &str,
    token: &str,
    user_id: &str,
    album_id: &str,
) -> Result<QueryResult, AppError> {
    get_json(
        client,
        device_id,
        token,
        "/Items",
        &[
            ("userId", user_id),
            ("ParentId", album_id),
            ("IncludeItemTypes", "Audio"),
            ("SortBy", "ParentIndexNumber,IndexNumber,SortName"),
            ("SortOrder", "Ascending"),
            ("Fields", TRACK_FIELDS),
        ],
    )
    .await
}

/// `GET /Users/{userId}/Items?AlbumArtistIds={artistId}` — an artist's albums,
/// newest first (FR-004).
pub async fn artist_albums(
    client: &JellyfinClient,
    device_id: &str,
    token: &str,
    user_id: &str,
    artist_id: &str,
) -> Result<QueryResult, AppError> {
    get_json(
        client,
        device_id,
        token,
        "/Items",
        &[
            ("userId", user_id),
            ("AlbumArtistIds", artist_id),
            ("IncludeItemTypes", "MusicAlbum"),
            ("Recursive", "true"),
            ("SortBy", "PremiereDate,ProductionYear,SortName"),
            ("SortOrder", "Descending"),
            ("Fields", ALBUM_WITH_COUNT_FIELDS),
        ],
    )
    .await
}

/// `GET /Items?ArtistIds={artistId}&IncludeItemTypes=Audio&SortBy=PlayCount` — the artist's
/// most-played tracks, play-count descending (feature 008, "Popular"). `ArtistIds` matches any
/// track the artist performs on (broader than `AlbumArtistIds`). `UserData` (and thus
/// `PlayCount`) is returned by default on user-scoped item queries, so each track carries its
/// per-user play count; ties fall back to sort name for a stable order on never-played artists.
pub async fn artist_top_tracks(
    client: &JellyfinClient,
    device_id: &str,
    token: &str,
    user_id: &str,
    artist_id: &str,
    limit: u32,
) -> Result<QueryResult, AppError> {
    let limit = limit.to_string();
    get_json(
        client,
        device_id,
        token,
        "/Items",
        &[
            ("userId", user_id),
            ("ArtistIds", artist_id),
            ("IncludeItemTypes", "Audio"),
            ("Recursive", "true"),
            ("SortBy", "PlayCount,SortName"),
            ("SortOrder", "Descending"),
            ("Fields", TRACK_FIELDS),
            ("Limit", &limit),
        ],
    )
    .await
}

/// `GET /Items/{id}/Similar` — artists Jellyfin relates to this one (feature 008, "Fans also
/// like"). Returns an empty list when the server has no similarity data, so the row hides. The
/// caller keeps only `MusicArtist` items in case the endpoint mixes in other types.
pub async fn similar_artists(
    client: &JellyfinClient,
    device_id: &str,
    token: &str,
    user_id: &str,
    artist_id: &str,
    limit: u32,
) -> Result<QueryResult, AppError> {
    let limit = limit.to_string();
    get_json(
        client,
        device_id,
        token,
        &format!("/Items/{artist_id}/Similar"),
        &[
            ("userId", user_id),
            ("Limit", &limit),
            ("Fields", ITEM_FIELDS),
        ],
    )
    .await
}

/// `GET /Items?ContributingArtistIds={id}&IncludeItemTypes=MusicAlbum` — albums the artist is
/// credited on (feature 008, "Appears On"), newest first. The caller subtracts the artist's own
/// discography (their `AlbumArtistIds` albums) to leave genuine guest appearances.
pub async fn artist_appears_on(
    client: &JellyfinClient,
    device_id: &str,
    token: &str,
    user_id: &str,
    artist_id: &str,
    limit: u32,
) -> Result<QueryResult, AppError> {
    let limit = limit.to_string();
    get_json(
        client,
        device_id,
        token,
        "/Items",
        &[
            ("userId", user_id),
            ("ContributingArtistIds", artist_id),
            ("IncludeItemTypes", "MusicAlbum"),
            ("Recursive", "true"),
            ("SortBy", "PremiereDate,ProductionYear,SortName"),
            ("SortOrder", "Descending"),
            ("Fields", ITEM_FIELDS),
            ("Limit", &limit),
        ],
    )
    .await
}

/// `GET /Users/{userId}/Items?IncludeItemTypes=Audio&SearchTerm=` — track search for the
/// playlist editor (feature 004, research D4). Narrowly scoped to finding tracks to add;
/// distinct from the future full Search page.
pub async fn search_tracks(
    client: &JellyfinClient,
    device_id: &str,
    token: &str,
    user_id: &str,
    q: &str,
    limit: u32,
) -> Result<QueryResult, AppError> {
    let limit = limit.to_string();
    get_json(
        client,
        device_id,
        token,
        "/Items",
        &[
            ("userId", user_id),
            ("IncludeItemTypes", "Audio"),
            ("Recursive", "true"),
            ("SearchTerm", q),
            ("SortBy", "SortName"),
            ("SortOrder", "Ascending"),
            ("Fields", TRACK_FIELDS),
            ("Limit", &limit),
        ],
    )
    .await
}

/// `GET /Users/{userId}/Items?IncludeItemTypes=MusicArtist&SearchTerm=` — artist search
/// for the playlist editor's unified search (feature 004).
pub async fn search_artists(
    client: &JellyfinClient,
    device_id: &str,
    token: &str,
    user_id: &str,
    q: &str,
    limit: u32,
) -> Result<QueryResult, AppError> {
    let limit = limit.to_string();
    get_json(
        client,
        device_id,
        token,
        "/Items",
        &[
            ("userId", user_id),
            ("IncludeItemTypes", "MusicArtist"),
            ("Recursive", "true"),
            ("SearchTerm", q),
            ("Fields", ITEM_FIELDS),
            ("Limit", &limit),
        ],
    )
    .await
}

/// `GET /Users/{userId}/Items?IncludeItemTypes=MusicAlbum&SearchTerm=` — album search for
/// the playlist editor's unified search (feature 004).
pub async fn search_albums(
    client: &JellyfinClient,
    device_id: &str,
    token: &str,
    user_id: &str,
    q: &str,
    limit: u32,
) -> Result<QueryResult, AppError> {
    let limit = limit.to_string();
    get_json(
        client,
        device_id,
        token,
        "/Items",
        &[
            ("userId", user_id),
            ("IncludeItemTypes", "MusicAlbum"),
            ("Recursive", "true"),
            ("SearchTerm", q),
            ("Fields", ITEM_FIELDS),
            ("Limit", &limit),
        ],
    )
    .await
}

/// `GET /Users/{userId}/Items?IncludeItemTypes=Playlist&SearchTerm=` — playlist search for the
/// platform-wide search (feature 006). `ChildCount` gives the track count for the result subtitle.
pub async fn search_playlists(
    client: &JellyfinClient,
    device_id: &str,
    token: &str,
    user_id: &str,
    q: &str,
    limit: u32,
) -> Result<QueryResult, AppError> {
    let limit = limit.to_string();
    get_json(
        client,
        device_id,
        token,
        "/Items",
        &[
            ("userId", user_id),
            ("IncludeItemTypes", "Playlist"),
            ("Recursive", "true"),
            ("SearchTerm", q),
            ("Fields", "ChildCount"),
            ("Limit", &limit),
        ],
    )
    .await
}
/// `GET /Users/{userId}/Items?Filters=IsFavorite&IncludeItemTypes=Audio` — the user's liked
/// tracks, powering the "Liked Songs" smart playlist. Sorted by sort name (Jellyfin doesn't
/// expose a "date favorited" sort). `UserData` (IsFavorite) is included by default on
/// user-scoped item queries, so `playlist_track` carries the favorite flag for each row.
pub async fn list_favorite_tracks(
    client: &JellyfinClient,
    device_id: &str,
    token: &str,
    user_id: &str,
    limit: u32,
) -> Result<QueryResult, AppError> {
    let limit = limit.to_string();
    get_json(
        client,
        device_id,
        token,
        "/Items",
        &[
            ("userId", user_id),
            ("Filters", "IsFavorite"),
            ("IncludeItemTypes", "Audio"),
            ("Recursive", "true"),
            ("SortBy", "SortName"),
            ("SortOrder", "Ascending"),
            ("Fields", TRACK_FIELDS),
            ("Limit", &limit),
        ],
    )
    .await
}

/// `GET /MusicGenres` — the music genres present in the library, sorted by name
/// (feature 006, "Browse all"). This is Jellyfin's dedicated genre endpoint: it returns
/// real genre items (with their own `Id` and `ImageTags`) in a single cheap call, instead
/// of paging the whole album list and aggregating client-side. Bound to `userId` so genre
/// images resolve against the same user context as the rest of the library.
pub async fn list_genres(
    client: &JellyfinClient,
    device_id: &str,
    token: &str,
    user_id: &str,
    limit: u32,
) -> Result<QueryResult, AppError> {
    let limit = limit.to_string();
    get_json(
        client,
        device_id,
        token,
        "/MusicGenres",
        &[
            ("userId", user_id),
            ("Recursive", "true"),
            ("SortBy", "SortName"),
            ("SortOrder", "Ascending"),
            ("Limit", &limit),
        ],
    )
    .await
}

/// A fetched cover-art image: raw bytes plus the upstream content type and ETag.
pub struct ImageResponse {
    pub content_type: String,
    pub etag: Option<String>,
    pub bytes: Vec<u8>,
}

/// `GET /Items/{id}/Images/{type}` — fetch cover-art bytes to proxy to the browser
/// (FR-006, FR-007). 404 → `NotFound` so the frontend shows its placeholder.
pub async fn image(
    client: &JellyfinClient,
    item_id: &str,
    image_type: &str,
    max_width: Option<u32>,
) -> Result<ImageResponse, AppError> {
    let mut req = client
        .http()
        .get(client.url(&format!("/Items/{item_id}/Images/{image_type}")));
    if let Some(w) = max_width {
        req = req.query(&[("maxWidth", w.to_string())]);
    }
    let resp = req.send().await.map_err(transport_error)?;

    match resp.status() {
        s if s.is_success() => {
            let content_type = resp
                .headers()
                .get(reqwest::header::CONTENT_TYPE)
                .and_then(|v| v.to_str().ok())
                .unwrap_or("application/octet-stream")
                .to_string();
            let etag = resp
                .headers()
                .get(reqwest::header::ETAG)
                .and_then(|v| v.to_str().ok())
                .map(|s| s.to_string());
            let bytes = resp
                .bytes()
                .await
                .map_err(|e| AppError::Upstream(e.to_string()))?
                .to_vec();
            Ok(ImageResponse {
                content_type,
                etag,
                bytes,
            })
        }
        reqwest::StatusCode::NOT_FOUND => Err(AppError::NotFound),
        other => Err(AppError::Upstream(format!("image: {other}"))),
    }
}

#[cfg(test)]
mod tests {
    use super::sort_params;

    /// Helper: collect the mapping into a lookup-friendly Vec for assertions.
    fn params(sort: &str, allow_dates: bool) -> Vec<(&'static str, &'static str)> {
        sort_params(sort, allow_dates)
    }

    #[test]
    fn name_and_unknown_fall_back_to_sortname_asc() {
        let expected = vec![("SortBy", "SortName"), ("SortOrder", "Ascending")];
        assert_eq!(params("name", true), expected);
        assert_eq!(params("", true), expected);
        assert_eq!(params("bogus", true), expected);
        assert_eq!(params("name", false), expected);
    }

    #[test]
    fn random_maps_to_random_sort() {
        assert_eq!(params("random", true), vec![("SortBy", "Random")]);
        assert_eq!(params("random", false), vec![("SortBy", "Random")]);
    }

    #[test]
    fn most_played_filters_to_played_items() {
        let expected = vec![
            ("SortBy", "PlayCount"),
            ("SortOrder", "Descending"),
            ("Filters", "IsPlayed"),
        ];
        assert_eq!(params("mostPlayed", true), expected);
        // Valid for artists too.
        assert_eq!(params("mostPlayed", false), expected);
    }

    #[test]
    fn date_sorts_apply_only_when_allowed() {
        assert_eq!(
            params("newlyAdded", true),
            vec![("SortBy", "DateCreated"), ("SortOrder", "Descending")],
        );
        assert_eq!(
            params("recentlyReleased", true),
            vec![
                ("SortBy", "PremiereDate,ProductionYear"),
                ("SortOrder", "Descending"),
            ],
        );
        // Not applicable to artists → fall back to name.
        let name = vec![("SortBy", "SortName"), ("SortOrder", "Ascending")];
        assert_eq!(params("newlyAdded", false), name);
        assert_eq!(params("recentlyReleased", false), name);
    }
}
