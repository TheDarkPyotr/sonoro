// Factories for fake library DTOs used by the page tests (feature 002).

export const fakeAlbumSummary = (over = {}) => ({
  id: 'al1',
  name: 'Slow Light',
  artistId: 'ar1',
  artistName: 'Vera Lune',
  year: 2025,
  hasPrimaryImage: false,
  ...over,
});

export const fakeArtistSummary = (over = {}) => ({
  id: 'ar1',
  name: 'Vera Lune',
  hasPrimaryImage: false,
  ...over,
});

export const fakeTrack = (over = {}) => ({
  id: 't1',
  name: 'Glass Harbour',
  trackNumber: 1,
  discNumber: 1,
  durationMs: 198000,
  artistName: 'Vera Lune',
  ...over,
});

export const fakeAlbumDetail = (over = {}) => ({
  id: 'al1',
  name: 'Slow Light',
  artistId: 'ar1',
  artistName: 'Vera Lune',
  year: 2025,
  hasPrimaryImage: false,
  trackCount: 2,
  tracks: [fakeTrack(), fakeTrack({ id: 't2', name: 'Undertow', trackNumber: 2, durationMs: 242000 })],
  ...over,
});

export const fakeArtistDetail = (over = {}) => ({
  id: 'ar1',
  name: 'Vera Lune',
  overview: 'Dreamy alt-pop.',
  hasPrimaryImage: false,
  albums: [fakeAlbumSummary()],
  ...over,
});

export const page = (items, total = items.length) => ({ items, total, offset: 0, limit: 100 });

// ---- playlist fixtures (feature 004) ----

export const fakePlaylistSummary = (over = {}) => ({
  id: 'p1',
  name: 'Late Nights',
  trackCount: 2,
  hasPrimaryImage: false,
  ...over,
});

export const fakePlaylistTrack = (over = {}) => ({
  id: 't1',
  name: 'Glass Harbour',
  artistName: 'Vera Lune',
  albumId: 'al1',
  albumName: 'Slow Light',
  durationMs: 198000,
  hasPrimaryImage: false,
  ...over,
});

export const fakePlaylistItem = (over = {}) => ({
  playlistItemId: 'pe1',
  track: fakePlaylistTrack(),
  ...over,
});

export const fakePlaylistDetail = (over = {}) => ({
  id: 'p1',
  name: 'Late Nights',
  description: 'Small-hours instrumentals.',
  owner: 'alex',
  trackCount: 2,
  durationMs: 419000,
  hasPrimaryImage: false,
  items: [
    fakePlaylistItem(),
    fakePlaylistItem({ playlistItemId: 'pe2', track: fakePlaylistTrack({ id: 't2', name: 'Saltwater', durationMs: 221000 }) }),
  ],
  ...over,
});

/** An ApiError-shaped object (code + message) for error-path tests. */
export const apiError = (code, message) => ({ name: 'ApiError', code, message: message || code });

// ---- player-bar / now-playing fixtures (feature 005) ----

export const fakeNowPlayingTrack = (over = {}) => ({
  id: 't1',
  name: 'Glass Harbour',
  artistName: 'Vera Lune',
  albumId: 'al1',
  albumName: 'Slow Light',
  durationMs: 198000,
  hasPrimaryImage: false,
  isFavorite: false,
  ...over,
});

export const fakeLyrics = (over = {}) => ({
  synced: true,
  lines: [
    { text: 'First line', startMs: 0 },
    { text: 'Second line', startMs: 5000 },
    { text: 'Third line', startMs: 12000 },
  ],
  ...over,
});
