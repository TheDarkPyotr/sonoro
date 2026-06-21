// Playback API helpers (feature 003). Audio is served by the backend stream proxy — the
// browser never streams from Jellyfin directly (Constitution Principle VI).

import { apiFetch } from './client.js';

/** Same-origin URL for a track's audio stream — use directly as an `<audio src>`. */
export function streamUrl(id) {
  return `/api/stream/${encodeURIComponent(id)}`;
}

/**
 * Best-effort playback report to Jellyfin (FR-013). Fire-and-forget: never throws and
 * never blocks playback — a failure (including a lost session) is swallowed here.
 * @param {{trackId: string, event: 'start'|'progress'|'stop', positionMs?: number}} report
 */
export function report({ trackId, event, positionMs }) {
  // opt out of the global 401 handler — a reporting call must not bounce the user to sign-in.
  return apiFetch('/playback/report', {
    method: 'POST',
    body: { trackId, event, positionMs },
    onAuthError: false,
  }).catch(() => {});
}
