//! Playback endpoints: audio streaming proxy, now-playing track metadata, and
//! best-effort playback reporting. Audio and metadata flow only through here so the
//! browser never streams from Jellyfin directly (Constitution Principle VI).

use axum::Json;
use axum::body::Body;
use axum::extract::Path;
use axum::http::{HeaderMap, StatusCode, header};
use axum::response::Response;
use serde::{Deserialize, Serialize};
use tower_sessions::Session;

use crate::error::AppError;
use crate::jellyfin::JellyfinClient;
use crate::jellyfin::models::BaseItem;
use crate::jellyfin::{library, playback};
use crate::session::SessionData;

/// Now-playing metadata for a single track (contracts/openapi.yaml `NowPlayingTrack`).
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NowPlayingTrack {
    pub id: String,
    pub name: String,
    pub artist_name: String,
    /// Album-artist id for navigation (feature 007). From `AlbumArtists[0].Id`; None when absent.
    pub artist_id: Option<String>,
    pub album_id: Option<String>,
    pub album_name: Option<String>,
    pub duration_ms: Option<i64>,
    pub has_primary_image: bool,
    pub is_favorite: bool,
}

impl From<BaseItem> for NowPlayingTrack {
    fn from(item: BaseItem) -> Self {
        let artist_name = item
            .artists
            .into_iter()
            .next()
            .filter(|s| !s.is_empty())
            .or_else(|| item.album_artists.first().map(|a| a.name.clone()))
            .unwrap_or_default();
        let artist_id = item.album_artists.first().map(|a| a.id.clone());
        let is_favorite = item.user_data.map(|u| u.is_favorite).unwrap_or(false);
        NowPlayingTrack {
            id: item.id,
            name: item.name.unwrap_or_default(),
            artist_name,
            artist_id,
            album_id: item.parent_id.or(item.album_id),
            album_name: item.album,
            duration_ms: item.run_time_ticks.map(|t| t / 10_000),
            has_primary_image: item.album_primary_image_tag.is_some(),
            is_favorite,
        }
    }
}

/// Lyrics for a track (contracts/openapi.yaml `Lyrics`). `lines` is empty when the server
/// has none (a normal, handled state — never an error).
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Lyrics {
    pub synced: bool,
    pub lines: Vec<LyricLine>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LyricLine {
    pub text: String,
    pub start_ms: Option<i64>,
}

async fn authed(session: &Session) -> Result<(SessionData, JellyfinClient), AppError> {
    let data = SessionData::load(session)
        .await?
        .ok_or(AppError::NoSession)?;
    let client = JellyfinClient::new(data.connection.base_url.clone());
    Ok((data, client))
}

/// `GET /api/stream/{id}` — proxy a track's audio, forwarding `Range` for seeking
/// (FR-001, FR-002). The upstream body is streamed, not buffered.
pub async fn stream(
    session: Session,
    Path(id): Path<String>,
    headers: HeaderMap,
) -> Result<Response, AppError> {
    let (data, client) = authed(&session).await?;
    let range = headers.get(header::RANGE);
    let resp = playback::stream(&client, &data.device_id, &data.jellyfin_token, &id, range).await?;

    // Mirror upstream status (200 full / 206 partial) and the relay headers, then stream
    // the body chunk-by-chunk to the client.
    let status = StatusCode::from_u16(resp.status.as_u16()).unwrap_or(StatusCode::OK);
    let mut out = Response::builder().status(status);
    if let Some(h) = out.headers_mut() {
        h.extend(playback::relay_headers(&resp.headers));
    }
    out.body(Body::from_stream(resp.upstream.bytes_stream()))
        .map_err(|e| AppError::Internal(e.to_string()))
}

/// `GET /api/library/tracks/{id}` — now-playing metadata for a single track (FR-003).
pub async fn track(
    session: Session,
    Path(id): Path<String>,
) -> Result<Json<NowPlayingTrack>, AppError> {
    let (data, client) = authed(&session).await?;
    let item = library::item(
        &client,
        &data.device_id,
        &data.jellyfin_token,
        &data.jellyfin_user_id,
        &id,
    )
    .await?;
    Ok(Json(NowPlayingTrack::from(item)))
}

/// `GET /api/library/tracks/{id}/lyrics` — lyrics for a track (FR-011). Absent lyrics return
/// `{ synced: false, lines: [] }` (status 200), so the UI shows a "no lyrics" state.
pub async fn lyrics(session: Session, Path(id): Path<String>) -> Result<Json<Lyrics>, AppError> {
    let (data, client) = authed(&session).await?;
    let upstream = playback::lyrics(&client, &data.device_id, &data.jellyfin_token, &id).await?;
    let lines: Vec<LyricLine> = upstream
        .map(|r| r.lyrics)
        .unwrap_or_default()
        .into_iter()
        .map(|l| LyricLine {
            text: l.text,
            // Jellyfin ticks are 100 ns units → milliseconds.
            start_ms: l.start.map(|t| t / 10_000),
        })
        .collect();
    let synced = lines.iter().any(|l| l.start_ms.is_some());
    Ok(Json(Lyrics { synced, lines }))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReportRequest {
    pub track_id: String,
    pub event: String,
    #[serde(default)]
    pub position_ms: Option<i64>,
}

/// `POST /api/playback/report` — best-effort playback reporting to Jellyfin (FR-013).
/// Always returns 204; an upstream failure is logged and never interrupts playback.
pub async fn report(
    session: Session,
    Json(req): Json<ReportRequest>,
) -> Result<StatusCode, AppError> {
    let (data, client) = authed(&session).await?;
    let event = match req.event.as_str() {
        "start" => playback::ReportEvent::Start,
        "stop" => playback::ReportEvent::Stop,
        _ => playback::ReportEvent::Progress,
    };
    if let Err(e) = playback::report(
        &client,
        &data.device_id,
        &data.jellyfin_token,
        &req.track_id,
        event,
        req.position_ms,
    )
    .await
    {
        tracing::warn!(error = %e, "playback report failed (non-fatal)");
    }
    Ok(StatusCode::NO_CONTENT)
}
