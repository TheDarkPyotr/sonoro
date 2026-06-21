// Typed client for the read-only library surface (contracts/openapi.yaml, feature 002).
// Built on apiFetch, so every call carries the session cookie and triggers the global
// 401 handler on a mid-use session loss. The browser reaches Jellyfin ONLY through these
// backend endpoints (Constitution Principle VI).

import { apiFetch } from './client.js';

function qs(params) {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== null);
  if (entries.length === 0) return '';
  return '?' + entries.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
}

export const library = {
  /**
   * GET /library/albums → Page<AlbumSummary>. `sort` (feature 007) selects the ordering for
   * Home's discovery rows: `name` (default) | `random` | `mostPlayed` | `newlyAdded` |
   * `recentlyReleased`. Omit it for the prior SortName-ascending behavior.
   */
  listAlbums: ({ limit, offset, sort } = {}) =>
    apiFetch(`/library/albums${qs({ limit, offset, sort })}`),

  /**
   * GET /library/artists → Page<ArtistSummary>. `sort` accepts `name` (default) | `random` |
   * `mostPlayed`; other values fall back to `name` server-side.
   */
  listArtists: ({ limit, offset, sort } = {}) =>
    apiFetch(`/library/artists${qs({ limit, offset, sort })}`),

  /** GET /library/albums/:id → AlbumDetail (throws ApiError('not_found') on 404). */
  getAlbum: (id) => apiFetch(`/library/albums/${encodeURIComponent(id)}`),

  /** GET /library/artists/:id → ArtistDetail (throws ApiError('not_found') on 404). */
  getArtist: (id) => apiFetch(`/library/artists/${encodeURIComponent(id)}`),

  /**
   * GET /library/artists/:id/top-tracks → Page<Track> (feature 008). The artist's most-played
   * tracks (play-count descending) for the "Popular" list. Each track carries `playCount`.
   */
  getArtistTopTracks: (id, { limit } = {}) =>
    apiFetch(`/library/artists/${encodeURIComponent(id)}/top-tracks${qs({ limit })}`),

  /**
   * GET /library/artists/:id/similar → Page<ArtistSummary> (feature 008). Similar artists for the
   * "Fans also like" row. Empty items array when the server has no related artists.
   */
  getArtistSimilar: (id, { limit } = {}) =>
    apiFetch(`/library/artists/${encodeURIComponent(id)}/similar${qs({ limit })}`),

  /**
   * GET /library/artists/:id/appears-on → Page<AlbumSummary> (feature 008). Albums the artist
   * contributes to but doesn't headline ("Appears On"); excludes their own discography.
   */
  getArtistAppearsOn: (id, { limit } = {}) =>
    apiFetch(`/library/artists/${encodeURIComponent(id)}/appears-on${qs({ limit })}`),

  /** GET /library/genres → GenreSummary[]. */
  listGenres: () => apiFetch(`/library/genres`),

  /** GET /library/tracks/:id → NowPlayingTrack (now-playing metadata; feature 003). */
  getTrack: (id) => apiFetch(`/library/tracks/${encodeURIComponent(id)}`),

  /** GET /library/tracks?q= → Page<PlaylistTrack> (editor track search; feature 004). */
  searchTracks: (q, { limit } = {}) => apiFetch(`/library/tracks${qs({ q, limit })}`),

  /**
   * GET /search?q= → { artists, albums, tracks, playlists } (platform-wide search; feature 006).
   * The single search backing every surface — top-bar dropdown, the full Search page, and the
   * playlist editor (which uses only artists/albums/tracks). Each group is capped at `limit`, and
   * every result item carries `isFavorite`.
   */
  search: (q, { limit } = {}) => apiFetch(`/search${qs({ q, limit })}`),

  /** GET /library/tracks/:id/lyrics → { synced, lines } (empty lines when none; feature 005). */
  getLyrics: (id) => apiFetch(`/library/tracks/${encodeURIComponent(id)}/lyrics`),
};

/**
 * URL for an album/artist cover image, served by the backend proxy. Use directly as an
 * `<img src>`. Only call for items whose `hasPrimaryImage` is true; otherwise render a
 * placeholder (FR-006, SC-005).
 */
export function imageUrl(id, { type = 'Primary', maxWidth } = {}) {
  return `/api/images/${encodeURIComponent(id)}${qs({ type, maxWidth })}`;
}
