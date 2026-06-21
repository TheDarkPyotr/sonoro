// Favorites (like) client (feature 005). Toggling a favorite persists to the user's server
// via the backend proxy — the browser never calls Jellyfin directly (Constitution
// Principle VI). Truthful writes: a rejected promise means the change did not persist.

import { apiFetch } from './client.js';

const enc = encodeURIComponent;

export const favorites = {
  /** GET /favorites/tracks → PlaylistTrack[]. The user's liked songs (feature 006). */
  listTracks: () => apiFetch('/favorites/tracks'),

  /** POST /favorites/:id → null. Mark the track a favorite. */
  set: (id) => apiFetch(`/favorites/${enc(id)}`, { method: 'POST' }),

  /** DELETE /favorites/:id → null. Remove the favorite. */
  remove: (id) => apiFetch(`/favorites/${enc(id)}`, { method: 'DELETE' }),
};
