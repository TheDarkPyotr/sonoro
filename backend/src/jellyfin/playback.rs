//! Jellyfin audio streaming + playback reporting. The ONLY place audio bytes and
//! play-state events cross to Jellyfin (Constitution Principle VI); the browser reaches
//! them through `/api/stream` and `/api/playback/report`.

use axum::http::{HeaderMap, HeaderValue};
use serde_json::json;

use crate::error::AppError;
use crate::jellyfin::client::{JellyfinClient, transport_error};

/// An upstream audio response to relay to the browser: status, selected headers, and the
/// streaming body (kept as a `reqwest::Response` so the caller can stream it without
/// buffering the whole file).
pub struct StreamResponse {
    pub status: reqwest::StatusCode,
    pub headers: reqwest::header::HeaderMap,
    pub upstream: reqwest::Response,
}

/// How long a single audio relay request may take end-to-end. Generous on purpose: the
/// JellyMusicDiscovery fallback (below) chains 302 redirects out to a CDN and the first
/// byte can lag while the remote source is resolved, and a long track streams for minutes.
/// The client's short default timeout (tuned for JSON API calls) would cut it mid-stream;
/// the connect timeout still guards against a dead host.
const STREAM_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(3600);

/// Issue a streaming GET, forwarding the browser's `Range` header. The body is NOT read.
async fn send_stream_request(
    client: &JellyfinClient,
    url: &str,
    query: &[(&str, &str)],
    device_id: &str,
    token: &str,
    range: Option<&HeaderValue>,
) -> Result<reqwest::Response, AppError> {
    let mut req = client
        .http()
        .get(url)
        .query(query)
        .timeout(STREAM_TIMEOUT)
        .header(
            "Authorization",
            JellyfinClient::auth_header(device_id, Some(token)),
        );
    if let Some(r) = range
        && let Ok(s) = r.to_str()
    {
        req = req.header(reqwest::header::RANGE, s);
    }
    req.send().await.map_err(transport_error)
}

fn into_stream_response(resp: reqwest::Response) -> StreamResponse {
    StreamResponse {
        status: resp.status(),
        headers: resp.headers().clone(),
        upstream: resp,
    }
}

/// `GET /Audio/{id}/stream?static=true` — fetch a track's audio, forwarding the client's
/// `Range` header so seeking yields `206 Partial Content`. The body is NOT read here; the
/// route handler streams it to the client.
///
/// Discovery fallback: tracks surfaced by the JellyMusicDiscovery plugin are stubs with no
/// local file, so Jellyfin's static endpoint 404/5xxs for them. In that case we retry the
/// plugin's own progressive endpoint `/mdiscover/stream?id={id}`, which resolves the remote
/// source (yt-dlp / slskd) and 302-redirects to the audio bytes (reqwest follows the chain).
/// Real library tracks succeed on the first request and never touch the fallback.
pub async fn stream(
    client: &JellyfinClient,
    device_id: &str,
    token: &str,
    item_id: &str,
    range: Option<&HeaderValue>,
) -> Result<StreamResponse, AppError> {
    let primary = client.url(&format!("/Audio/{item_id}/stream"));
    let resp =
        send_stream_request(client, &primary, &[("static", "true")], device_id, token, range)
            .await?;
    let status = resp.status();

    if status.is_success() || status == reqwest::StatusCode::PARTIAL_CONTENT {
        return Ok(into_stream_response(resp));
    }
    if status == reqwest::StatusCode::UNAUTHORIZED || status == reqwest::StatusCode::FORBIDDEN {
        return Err(AppError::InvalidCredentials);
    }

    // The static endpoint can't serve this item — most likely a discovery stub. Try the
    // plugin's progressive stream before giving up.
    let fallback = client.url("/mdiscover/stream");
    if let Ok(fb) =
        send_stream_request(client, &fallback, &[("id", item_id)], device_id, token, range).await
    {
        let fb_status = fb.status();
        if fb_status.is_success() || fb_status == reqwest::StatusCode::PARTIAL_CONTENT {
            return Ok(into_stream_response(fb));
        }
    }

    // Neither path served the track — surface the original upstream failure.
    if status == reqwest::StatusCode::NOT_FOUND {
        Err(AppError::NotFound)
    } else {
        Err(AppError::Upstream(format!("stream: {status}")))
    }
}

/// A playback lifecycle event reported to Jellyfin (FR-013).
#[derive(Clone, Copy)]
pub enum ReportEvent {
    Start,
    Progress,
    Stop,
}

/// Report a playback event to Jellyfin. Best-effort: errors are returned for logging but
/// the caller treats reporting as non-blocking (a failure never interrupts playback).
pub async fn report(
    client: &JellyfinClient,
    device_id: &str,
    token: &str,
    item_id: &str,
    event: ReportEvent,
    position_ms: Option<i64>,
) -> Result<(), AppError> {
    let path = match event {
        ReportEvent::Start => "/Sessions/Playing",
        ReportEvent::Progress => "/Sessions/Playing/Progress",
        ReportEvent::Stop => "/Sessions/Playing/Stopped",
    };
    // Jellyfin position is in ticks (100 ns).
    let position_ticks = position_ms.map(|ms| ms * 10_000).unwrap_or(0);
    let body = json!({
        "ItemId": item_id,
        "PositionTicks": position_ticks,
        "IsPaused": false,
    });

    let resp = client
        .http()
        .post(client.url(path))
        .header(
            "Authorization",
            JellyfinClient::auth_header(device_id, Some(token)),
        )
        .json(&body)
        .send()
        .await
        .map_err(transport_error)?;

    if resp.status().is_success() {
        Ok(())
    } else {
        Err(AppError::Upstream(format!(
            "report {path}: {}",
            resp.status()
        )))
    }
}

/// `GET /Audio/{id}/Lyrics` — fetch a track's lyrics (feature 005, research D2). Returns the
/// upstream lyric lines, or `None` when the server has no lyrics (upstream 404), which the
/// route maps to an empty (non-error) result.
pub async fn lyrics(
    client: &JellyfinClient,
    device_id: &str,
    token: &str,
    item_id: &str,
) -> Result<Option<crate::jellyfin::models::LyricsResponse>, AppError> {
    let resp = client
        .http()
        .get(client.url(&format!("/Audio/{item_id}/Lyrics")))
        .header(
            "Authorization",
            JellyfinClient::auth_header(device_id, Some(token)),
        )
        .send()
        .await
        .map_err(transport_error)?;
    let status = resp.status();
    if status == reqwest::StatusCode::NOT_FOUND {
        return Ok(None); // no lyrics for this track — a normal, handled state
    }
    if status == reqwest::StatusCode::UNAUTHORIZED || status == reqwest::StatusCode::FORBIDDEN {
        return Err(AppError::InvalidCredentials);
    }
    if !status.is_success() {
        return Err(AppError::Upstream(format!("lyrics: {status}")));
    }
    resp.json::<crate::jellyfin::models::LyricsResponse>()
        .await
        .map(Some)
        .map_err(|e| AppError::Upstream(e.to_string()))
}

/// Copy the headers that matter for audio relay (content type, length, range) from the
/// upstream response into a fresh axum-bound `HeaderMap`.
pub fn relay_headers(upstream: &reqwest::header::HeaderMap) -> HeaderMap {
    use reqwest::header::{ACCEPT_RANGES, CONTENT_LENGTH, CONTENT_RANGE, CONTENT_TYPE};
    let mut out = HeaderMap::new();
    for name in [CONTENT_TYPE, CONTENT_LENGTH, CONTENT_RANGE, ACCEPT_RANGES] {
        if let Some(v) = upstream.get(&name)
            && let Ok(val) = HeaderValue::from_bytes(v.as_bytes())
        {
            out.insert(name, val);
        }
    }
    out
}
