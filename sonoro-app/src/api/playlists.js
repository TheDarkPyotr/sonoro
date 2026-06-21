// Typed client for the playlist surface (contracts/openapi.yaml, feature 004). Built on
// apiFetch, so every call carries the session cookie and triggers the global 401 handler
// on a mid-use session loss. The browser reaches Jellyfin ONLY through these backend
// endpoints (Constitution Principle VI). Writes report success/failure truthfully — a
// rejected promise means the change did not persist (FR-014).

import { apiFetch } from './client.js';

const enc = encodeURIComponent;

export const playlists = {
  /** GET /playlists → Page<PlaylistSummary>. */
  list: () => apiFetch('/playlists'),

  /** GET /playlists/:id → PlaylistDetail (throws ApiError('not_found') on 404). */
  get: (id) => apiFetch(`/playlists/${enc(id)}`),

  /** POST /playlists → { id }. `trackIds` order is preserved server-side. */
  create: ({ name, description, trackIds } = {}) =>
    apiFetch('/playlists', {
      method: 'POST',
      body: { name, description, trackIds: trackIds || [] },
    }),

  /** PATCH /playlists/:id → null. Supply at least one of name/description. */
  update: (id, { name, description } = {}) =>
    apiFetch(`/playlists/${enc(id)}`, { method: 'PATCH', body: { name, description } }),

  /** DELETE /playlists/:id → null. */
  remove: (id) => apiFetch(`/playlists/${enc(id)}`, { method: 'DELETE' }),

  /** POST /playlists/:id/items → null. Appends `trackIds` in order. */
  addItems: (id, trackIds) =>
    apiFetch(`/playlists/${enc(id)}/items`, { method: 'POST', body: { trackIds } }),

  /** DELETE /playlists/:id/items → null. Removes entries by their playlistItemId. */
  removeItems: (id, playlistItemIds) =>
    apiFetch(`/playlists/${enc(id)}/items`, { method: 'DELETE', body: { playlistItemIds } }),

  /** POST /playlists/:id/items/:playlistItemId/move → null. 0-based target index. */
  moveItem: (id, playlistItemId, toIndex) =>
    apiFetch(`/playlists/${enc(id)}/items/${enc(playlistItemId)}/move`, {
      method: 'POST',
      body: { toIndex },
    }),
};
