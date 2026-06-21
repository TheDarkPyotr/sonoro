//! Read-only library browsing endpoints (`/api/library/*`) and the cover-art proxy
//! (`/api/images/{id}`). All data and images flow through here so the browser never
//! contacts Jellyfin directly (Constitution Principle VI). Authorization uses the
//! server-side session established in feature 001.

use axum::Json;
use axum::body::Body;
use axum::extract::{Path, Query};
use axum::http::{HeaderMap, StatusCode, header};
use axum::response::{IntoResponse, Response};
use serde::{Deserialize, Serialize};
use tower_sessions::Session;

use crate::error::AppError;
use crate::jellyfin::JellyfinClient;
use crate::jellyfin::library;
use crate::jellyfin::models::BaseItem;
use crate::routes::playlists::{
    PlaylistSummary, PlaylistTrack, playlist_summary, playlist_track,
};
use crate::session::SessionData;

const DEFAULT_LIMIT: u32 = 100;
const MAX_LIMIT: u32 = 500;

/// How long browsers/proxies may cache proxied cover art. Artwork is effectively
/// immutable per image tag, so a long max-age is safe (SC-002, SC-006).
const IMAGE_CACHE_CONTROL: &str = "public, max-age=86400";

// ---- API DTOs (camelCase; contracts/openapi.yaml) -------------------------------

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AlbumSummary {
    pub id: String,
    pub name: String,
    pub artist_id: Option<String>,
    pub artist_name: String,
    pub year: Option<i32>,
    pub has_primary_image: bool,
    /// From Jellyfin `UserData.IsFavorite` (feature 006). Default false when absent.
    pub is_favorite: bool,
    /// Track count (Jellyfin `ChildCount`) when known — drives the artist-page discography's
    /// Single/EP/Album classification (feature 008). Absent on queries that don't request it.
    pub track_count: Option<i32>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ArtistSummary {
    pub id: String,
    pub name: String,
    pub has_primary_image: bool,
    /// From Jellyfin `UserData.IsFavorite` (feature 006). Default false when absent.
    pub is_favorite: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Track {
    pub id: String,
    pub name: String,
    pub track_number: Option<i32>,
    pub disc_number: Option<i32>,
    pub duration_ms: Option<i64>,
    pub artist_name: String,
    /// Album-artist id for navigation (feature 007). From `AlbumArtists[0].Id`; None when absent.
    pub artist_id: Option<String>,
    /// The track's album id (Jellyfin `AlbumId`, falling back to `ParentId`) — used to render the
    /// album cover next to the track in lists that aren't already on an album page (feature 008).
    pub album_id: Option<String>,
    /// Whether the album has a primary image (Jellyfin `AlbumPrimaryImageTag`); when false the
    /// track row shows a placeholder rather than a broken/empty cover.
    pub has_album_image: bool,
    /// Per-user play count (Jellyfin `UserData.PlayCount`) for the artist-page "Popular" list
    /// (feature 008). None/0 → the frontend shows no count. Absent on queries without user data.
    pub play_count: Option<i64>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AlbumDetail {
    pub id: String,
    pub name: String,
    pub artist_id: Option<String>,
    pub artist_name: String,
    pub year: Option<i32>,
    pub has_primary_image: bool,
    pub track_count: usize,
    pub tracks: Vec<Track>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ArtistDetail {
    pub id: String,
    pub name: String,
    pub overview: Option<String>,
    pub has_primary_image: bool,
    /// Whether Jellyfin has a `Backdrop` image — the artist hero prefers it over `Primary`
    /// (feature 008). False → the hero falls back to the primary image, then a placeholder.
    pub has_backdrop: bool,
    /// Follow state — from Jellyfin `UserData.IsFavorite` (feature 008; artist Follow == favorite).
    pub is_favorite: bool,
    /// Genre names (Jellyfin `Genres`) for the About panel (feature 008). Empty when none.
    pub genres: Vec<String>,
    pub albums: Vec<AlbumSummary>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Page<T> {
    pub items: Vec<T>,
    pub total: i64,
    pub offset: u32,
    pub limit: u32,
}

// ---- BaseItem → DTO mappers -----------------------------------------------------

fn album_summary(item: BaseItem) -> AlbumSummary {
    let is_favorite = item.user_data.as_ref().is_some_and(|u| u.is_favorite);
    let artist = item.album_artists.into_iter().next();
    AlbumSummary {
        id: item.id,
        name: item.name.unwrap_or_default(),
        artist_id: artist.as_ref().map(|a| a.id.clone()),
        artist_name: artist.map(|a| a.name).unwrap_or_default(),
        year: item.production_year,
        has_primary_image: item.image_tags.primary.is_some(),
        is_favorite,
        track_count: item.child_count,
    }
}

fn artist_summary(item: BaseItem) -> ArtistSummary {
    ArtistSummary {
        is_favorite: item.user_data.as_ref().is_some_and(|u| u.is_favorite),
        id: item.id,
        name: item.name.unwrap_or_default(),
        has_primary_image: item.image_tags.primary.is_some(),
    }
}

fn track(item: BaseItem, album_artist: &str) -> Track {
    let artist_name = item
        .artists
        .into_iter()
        .next()
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| album_artist.to_string());
    let artist_id = item.album_artists.first().map(|a| a.id.clone());
    let play_count = item.user_data.as_ref().and_then(|u| u.play_count);
    let album_id = item.album_id.clone().or_else(|| item.parent_id.clone());
    let has_album_image = item.album_primary_image_tag.is_some();
    Track {
        id: item.id,
        name: item.name.unwrap_or_default(),
        track_number: item.index_number,
        disc_number: item.parent_index_number,
        // Jellyfin ticks are 100 ns units → milliseconds.
        duration_ms: item.run_time_ticks.map(|t| t / 10_000),
        artist_name,
        artist_id,
        album_id,
        has_album_image,
        play_count,
    }
}

// ---- Shared session/client plumbing ---------------------------------------------

/// Load the authenticated session or fail with `NoSession`, and build a Jellyfin client
/// bound to the session's verified server.
async fn authed(session: &Session) -> Result<(SessionData, JellyfinClient), AppError> {
    let data = SessionData::load(session)
        .await?
        .ok_or(AppError::NoSession)?;
    let client = JellyfinClient::new(data.connection.base_url.clone());
    Ok((data, client))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListParams {
    #[serde(default)]
    pub limit: Option<u32>,
    #[serde(default)]
    pub offset: Option<u32>,
    /// Selection/ordering rule for the Home discovery rows (feature 007):
    /// `name` (default) | `random` | `mostPlayed` | `newlyAdded` | `recentlyReleased`.
    /// Validated server-side in `jellyfin::library::sort_params`; unknown/N-A values fall
    /// back to `name`, so today's behavior is preserved when absent.
    #[serde(default)]
    pub sort: Option<String>,
}

impl ListParams {
    fn resolved(&self) -> (u32, u32) {
        let limit = self.limit.unwrap_or(DEFAULT_LIMIT).clamp(1, MAX_LIMIT);
        let offset = self.offset.unwrap_or(0);
        (limit, offset)
    }
}

/// Default/maximum item counts for the artist-page section endpoints (feature 008).
const TOP_TRACKS_DEFAULT_LIMIT: u32 = 10;
const RELATED_DEFAULT_LIMIT: u32 = 20;
const SECTION_MAX_LIMIT: u32 = 50;

/// Query params for the artist-page section endpoints — an optional `limit` only.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SectionParams {
    #[serde(default)]
    pub limit: Option<u32>,
}

// ---- Handlers -------------------------------------------------------------------

/// `GET /api/library/albums` — a page of albums (FR-001, US1).
pub async fn albums(
    session: Session,
    Query(params): Query<ListParams>,
) -> Result<Json<Page<AlbumSummary>>, AppError> {
    let (data, client) = authed(&session).await?;
    let (limit, offset) = params.resolved();
    let sort = params.sort.as_deref().unwrap_or("name");
    let result = library::list_albums(
        &client,
        &data.device_id,
        &data.jellyfin_token,
        &data.jellyfin_user_id,
        limit,
        offset,
        sort,
    )
    .await?;
    Ok(Json(Page {
        items: result.items.into_iter().map(album_summary).collect(),
        total: result.total_record_count,
        offset,
        limit,
    }))
}

/// `GET /api/library/artists` — a page of album-artists (FR-002, US1).
pub async fn artists(
    session: Session,
    Query(params): Query<ListParams>,
) -> Result<Json<Page<ArtistSummary>>, AppError> {
    let (data, client) = authed(&session).await?;
    let (limit, offset) = params.resolved();
    let sort = params.sort.as_deref().unwrap_or("name");
    let result = library::list_artists(
        &client,
        &data.device_id,
        &data.jellyfin_token,
        &data.jellyfin_user_id,
        limit,
        offset,
        sort,
    )
    .await?;
    Ok(Json(Page {
        items: result.items.into_iter().map(artist_summary).collect(),
        total: result.total_record_count,
        offset,
        limit,
    }))
}

/// `GET /api/library/albums/{id}` — album metadata + ordered tracks (FR-003, US2).
pub async fn album(
    session: Session,
    Path(id): Path<String>,
) -> Result<Json<AlbumDetail>, AppError> {
    let (data, client) = authed(&session).await?;
    let item = library::item(
        &client,
        &data.device_id,
        &data.jellyfin_token,
        &data.jellyfin_user_id,
        &id,
    )
    .await?;
    let summary = album_summary(item);
    let tracks_result = library::album_tracks(
        &client,
        &data.device_id,
        &data.jellyfin_token,
        &data.jellyfin_user_id,
        &id,
    )
    .await?;
    let tracks: Vec<Track> = tracks_result
        .items
        .into_iter()
        .map(|t| track(t, &summary.artist_name))
        .collect();
    Ok(Json(AlbumDetail {
        id: summary.id,
        name: summary.name,
        artist_id: summary.artist_id,
        artist_name: summary.artist_name,
        year: summary.year,
        has_primary_image: summary.has_primary_image,
        track_count: tracks.len(),
        tracks,
    }))
}

/// `GET /api/library/artists/{id}` — artist metadata + discography (FR-004, US3).
pub async fn artist(
    session: Session,
    Path(id): Path<String>,
) -> Result<Json<ArtistDetail>, AppError> {
    let (data, client) = authed(&session).await?;
    let item = library::item(
        &client,
        &data.device_id,
        &data.jellyfin_token,
        &data.jellyfin_user_id,
        &id,
    )
    .await?;
    let overview = item.overview.clone();
    let has_primary_image = item.image_tags.primary.is_some();
    let has_backdrop = !item.backdrop_image_tags.is_empty();
    let is_favorite = item.user_data.as_ref().is_some_and(|u| u.is_favorite);
    let genres = item.genres.clone();
    let name = item.name.clone().unwrap_or_default();

    let albums_result = library::artist_albums(
        &client,
        &data.device_id,
        &data.jellyfin_token,
        &data.jellyfin_user_id,
        &id,
    )
    .await?;
    Ok(Json(ArtistDetail {
        id,
        name,
        overview,
        has_primary_image,
        has_backdrop,
        is_favorite,
        genres,
        albums: albums_result.items.into_iter().map(album_summary).collect(),
    }))
}

/// `GET /api/library/artists/{id}/top-tracks` — the artist's most-played tracks, play-count
/// descending ("Popular"; feature 008, US2). Empty `items` when the artist has no tracks.
pub async fn artist_top_tracks(
    session: Session,
    Path(id): Path<String>,
    Query(params): Query<SectionParams>,
) -> Result<Json<Page<Track>>, AppError> {
    let (data, client) = authed(&session).await?;
    let limit = params
        .limit
        .unwrap_or(TOP_TRACKS_DEFAULT_LIMIT)
        .clamp(1, SECTION_MAX_LIMIT);
    let result = library::artist_top_tracks(
        &client,
        &data.device_id,
        &data.jellyfin_token,
        &data.jellyfin_user_id,
        &id,
        limit,
    )
    .await?;
    // The performing artist is the page's artist; track-level `Artists` supplies the name.
    let items: Vec<Track> = result.items.into_iter().map(|t| track(t, "")).collect();
    Ok(Json(Page {
        total: result.total_record_count,
        items,
        offset: 0,
        limit,
    }))
}

/// `GET /api/library/artists/{id}/similar` — similar artists ("Fans also like"; feature 008,
/// US4). Filters the mixed `/Items/{id}/Similar` results to artists; empty when none.
pub async fn artist_similar(
    session: Session,
    Path(id): Path<String>,
    Query(params): Query<SectionParams>,
) -> Result<Json<Page<ArtistSummary>>, AppError> {
    let (data, client) = authed(&session).await?;
    let limit = params
        .limit
        .unwrap_or(RELATED_DEFAULT_LIMIT)
        .clamp(1, SECTION_MAX_LIMIT);
    let result = library::similar_artists(
        &client,
        &data.device_id,
        &data.jellyfin_token,
        &data.jellyfin_user_id,
        &id,
        limit,
    )
    .await?;
    let items: Vec<ArtistSummary> = result
        .items
        .into_iter()
        .filter(|i| i.item_type.as_deref() == Some("MusicArtist"))
        .map(artist_summary)
        .collect();
    let total = items.len() as i64;
    Ok(Json(Page {
        items,
        total,
        offset: 0,
        limit,
    }))
}

/// `GET /api/library/artists/{id}/appears-on` — albums the artist contributes to but doesn't
/// headline ("Appears On"; feature 008, US4). Excludes the artist's own discography. Empty when
/// the artist has no guest appearances.
pub async fn artist_appears_on(
    session: Session,
    Path(id): Path<String>,
    Query(params): Query<SectionParams>,
) -> Result<Json<Page<AlbumSummary>>, AppError> {
    let (data, client) = authed(&session).await?;
    let limit = params
        .limit
        .unwrap_or(RELATED_DEFAULT_LIMIT)
        .clamp(1, SECTION_MAX_LIMIT);
    let (d, t, u) = (
        &data.device_id,
        &data.jellyfin_token,
        &data.jellyfin_user_id,
    );
    // Exclude the artist's own releases so only genuine guest appearances remain.
    let own = library::artist_albums(&client, d, t, u, &id).await?;
    let own_ids: std::collections::HashSet<String> =
        own.items.into_iter().map(|i| i.id).collect();
    let result = library::artist_appears_on(&client, d, t, u, &id, limit).await?;
    let items: Vec<AlbumSummary> = result
        .items
        .into_iter()
        .filter(|i| !own_ids.contains(&i.id))
        .map(album_summary)
        .collect();
    let total = items.len() as i64;
    Ok(Json(Page {
        items,
        total,
        offset: 0,
        limit,
    }))
}

/// `GET /api/library/genres` — the music genres in the library, for the Search page's
/// "Browse all" tiles (feature 006). Backed by Jellyfin's dedicated `/MusicGenres`
/// endpoint, so each genre carries a real `id` (usable with the cover-art proxy) and an
/// `isFavorite`-independent primary-image flag.
pub async fn genres(session: Session) -> Result<Json<Vec<GenreSummary>>, AppError> {
    let (data, client) = authed(&session).await?;
    let result = library::list_genres(
        &client,
        &data.device_id,
        &data.jellyfin_token,
        &data.jellyfin_user_id,
        MAX_LIMIT,
    )
    .await?;

    Ok(Json(
        result
            .items
            .into_iter()
            .map(|i| GenreSummary {
                has_primary_image: i.image_tags.primary.is_some(),
                id: i.id,
                name: i.name.unwrap_or_default(),
            })
            .collect(),
    ))
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GenreSummary {
    pub id: String,
    pub name: String,
    /// Whether Jellyfin has a primary image for this genre (drives the proxy URL vs. a
    /// gradient fallback on the client).
    pub has_primary_image: bool,
}

// ---- Unified search (GET /api/search?q=) ----------------------------------------

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchResults {
    pub artists: Vec<ArtistSummary>,
    pub albums: Vec<AlbumSummary>,
    pub tracks: Vec<PlaylistTrack>,
    pub playlists: Vec<PlaylistSummary>,
}

const SEARCH_DEFAULT_LIMIT: u32 = 20;
const SEARCH_MAX_LIMIT: u32 = 50;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchParams {
    pub q: String,
    #[serde(default)]
    pub limit: Option<u32>,
}

/// `GET /api/search?q=&limit=` — unified library search across artists, albums, and tracks
/// for the playlist editor (feature 004). Each type is capped at `limit`.
pub async fn search(
    session: Session,
    Query(params): Query<SearchParams>,
) -> Result<Json<SearchResults>, AppError> {
    let (data, client) = authed(&session).await?;
    let q = params.q.trim();
    if q.is_empty() {
        return Ok(Json(SearchResults {
            artists: vec![],
            albums: vec![],
            tracks: vec![],
            playlists: vec![],
        }));
    }
    let limit = params
        .limit
        .unwrap_or(SEARCH_DEFAULT_LIMIT)
        .clamp(1, SEARCH_MAX_LIMIT);
    let (d, t, u) = (
        &data.device_id,
        &data.jellyfin_token,
        &data.jellyfin_user_id,
    );

    let artists = library::search_artists(&client, d, t, u, q, limit).await?;
    let albums = library::search_albums(&client, d, t, u, q, limit).await?;
    let tracks = library::search_tracks(&client, d, t, u, q, limit).await?;
    let playlists = library::search_playlists(&client, d, t, u, q, limit).await?;

    Ok(Json(SearchResults {
        artists: artists.items.into_iter().map(artist_summary).collect(),
        albums: albums.items.into_iter().map(album_summary).collect(),
        tracks: tracks.items.into_iter().map(playlist_track).collect(),
        playlists: playlists.items.into_iter().map(playlist_summary).collect(),
    }))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImageParams {
    #[serde(default)]
    pub r#type: Option<String>,
    #[serde(default)]
    pub max_width: Option<u32>,
}

/// `GET /api/images/{id}` — proxy an album/artist cover image (FR-006, FR-007, US1).
pub async fn image(
    session: Session,
    Path(id): Path<String>,
    Query(params): Query<ImageParams>,
    headers: HeaderMap,
) -> Result<Response, AppError> {
    let (_data, client) = authed(&session).await?;
    let image_type = params.r#type.as_deref().unwrap_or("Primary");
    let img = library::image(&client, &id, image_type, params.max_width).await?;

    // Conditional request: if the caller already has this exact image, save the bytes.
    if let (Some(etag), Some(inm)) = (&img.etag, headers.get(header::IF_NONE_MATCH))
        && inm.to_str().is_ok_and(|v| v == etag)
    {
        return Ok(StatusCode::NOT_MODIFIED.into_response());
    }

    let mut resp = Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, &img.content_type)
        .header(header::CACHE_CONTROL, IMAGE_CACHE_CONTROL);
    if let Some(etag) = &img.etag {
        resp = resp.header(header::ETAG, etag);
    }
    resp.body(Body::from(img.bytes))
        .map_err(|e| AppError::Internal(e.to_string()))
}
