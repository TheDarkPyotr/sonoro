// ---------------------------------------------------------------------------
// Sonoro mock library. In production these shapes map to Jellyfin's
// /Items, /Artists, /Albums and /Playlists responses.
// ---------------------------------------------------------------------------

export const artists = [
  { id: 'a1', name: 'Vera Lune', seed: 'vera lune', listeners: '1.4M', bio: 'New Zealand songwriter blending dreamy alt-pop with earthy acoustic textures. A sound that is nostalgic and entirely her own.' },
  { id: 'a2', name: 'Kit North', seed: 'kit north', listeners: '1.2M', bio: 'Producer and multi-instrumentalist crafting widescreen, propulsive instrumentals.' },
  { id: 'a3', name: 'Mara Sea', seed: 'mara sea', listeners: '3.4M', bio: 'Auckland producer working in warm, tidal electronic textures.' },
  { id: 'a4', name: 'Atlas Bloom', seed: 'atlas bloom', listeners: '640K', bio: 'Field recordings meet modular synthesis.' },
  { id: 'a5', name: 'Low Tide', seed: 'low tide', listeners: '512K', bio: 'Slowcore trio from the coast.' },
  { id: 'a6', name: 'Nova Reign', seed: 'nova reign', listeners: '880K', bio: 'Cinematic synth-pop.' },
];

const T = (id, title, artistId, albumId, dur, liked = false) => ({ id, title, artistId, albumId, dur, liked });

export const albums = [
  {
    id: 'al1', title: 'Slow Light', artistId: 'a1', year: 2025, seed: 'slow light',
    blurb: 'A hushed, late-night record built on tape loops and a single upright piano.',
    trackIds: ['s1', 's2', 's3', 's4', 's5', 's6'],
  },
  { id: 'al2', title: 'Paper Moons', artistId: 'a2', year: 2025, seed: 'paper moons', blurb: 'Widescreen instrumentals for the drive home.', trackIds: ['s7', 's8', 's9'] },
  { id: 'al3', title: 'Tidal', artistId: 'a3', year: 2024, seed: 'tidal', blurb: 'Warm, tidal electronic textures.', trackIds: ['s10', 's11', 's12'] },
  { id: 'al4', title: 'Field Notes', artistId: 'a4', year: 2023, seed: 'field notes', blurb: 'Field recordings meet modular synthesis.', trackIds: ['s13', 's14'] },
  { id: 'al5', title: 'Embers', artistId: 'a5', year: 2022, seed: 'embers', blurb: 'Slowcore at dusk.', trackIds: ['s15', 's16'] },
  { id: 'al6', title: 'Cinder', artistId: 'a6', year: 2021, seed: 'cinder', blurb: 'Cinematic synth-pop.', trackIds: ['s17', 's18'] },
];

export const songs = [
  T('s1', 'Glass Harbour', 'a1', 'al1', 198, true),
  T('s2', 'Undertow', 'a1', 'al1', 242),
  T('s3', 'Paper Tide', 'a1', 'al1', 174, true),
  T('s4', 'Low Hum', 'a1', 'al1', 311),
  T('s5', 'Still Water', 'a1', 'al1', 227),
  T('s6', 'Nightline', 'a1', 'al1', 295),
  T('s7', 'Night Drive', 'a2', 'al2', 242, true),
  T('s8', 'Headlights', 'a2', 'al2', 198),
  T('s9', 'North Star', 'a2', 'al2', 263),
  T('s10', 'Currents', 'a3', 'al3', 188, true),
  T('s11', 'Saltwater', 'a3', 'al3', 221),
  T('s12', 'Harbor Lights', 'a3', 'al3', 252),
  T('s13', 'Open Field', 'a4', 'al4', 311),
  T('s14', 'Slow Bloom', 'a4', 'al4', 274),
  T('s15', 'Dusk', 'a5', 'al5', 227, true),
  T('s16', 'Embers', 'a5', 'al5', 213),
  T('s17', 'Reverie', 'a6', 'al6', 201),
  T('s18', 'Cinder', 'a6', 'al6', 233),
];

export const playlists = [
  { id: 'p1', title: 'Late Nights', owner: 'Alex', seed: 'late nights', desc: 'Minimal, propulsive instrumentals for the small hours. Updated weekly.', trackIds: ['s1', 's7', 's10', 's16', 's4', 's12'] },
  { id: 'p2', title: 'Focus Flow', owner: 'Alex', seed: 'focus flow', desc: 'Deep-work instrumentals.', trackIds: ['s2', 's9', 's13', 's11', 's5'] },
  { id: 'p3', title: 'Road Trip', owner: 'Alex', seed: 'road trip', desc: 'Collaborative · windows down.', trackIds: ['s7', 's8', 's3', 's17', 's10'] },
];

export const genres = [
  { name: 'Electronic', count: 812, span: 2 },
  { name: 'Jazz', count: 204 },
  { name: 'Ambient', count: 156 },
  { name: 'Indie', count: 389 },
  { name: 'Hip-Hop', count: 521 },
  { name: 'R&B / Soul', count: 298, span: 2 },
  { name: 'Rock', count: 634 },
  { name: 'Classical', count: 147 },
  { name: 'Folk', count: 88 },
  { name: 'Pop', count: 742 },
];

// ---- lookups & helpers ----------------------------------------------------
export const artistById = (id) => artists.find((a) => a.id === id);
export const albumById = (id) => albums.find((a) => a.id === id);
export const songById = (id) => songs.find((s) => s.id === id);
export const songsByIds = (ids) => ids.map(songById).filter(Boolean);
export const albumsByArtist = (id) => albums.filter((a) => a.artistId === id);
export const likedSongs = () => songs.filter((s) => s.liked);

export const artistName = (artistId) => artistById(artistId)?.name ?? 'Unknown';
export const albumTitle = (albumId) => albumById(albumId)?.title ?? '';

export const fmtTime = (sec) => {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
};

// ---- derived "smart" library views (mock — reorder the same library) -----
export const recentlyPlayed = () => [albums[2], albums[0], albums[4], albums[1], albums[5], albums[3]];
export const mostPlayed = () => [albums[0], albums[2], albums[1], albums[5], albums[3], albums[4]];
export const newlyAdded = () => [...albums].slice().reverse();
export const recentlyReleased = () => [...albums].sort((a, b) => b.year - a.year);

// ---- lyrics (mock, time-coded) -------------------------------------------
// In production: Jellyfin /Audio/{id}/Lyrics or an .lrc sidecar file.
const SAMPLE_LYRICS = [
  'The lights go dim along the bay',
  'and all the boats have drifted out',
  "I'm holding on to glass and rain",
  'the undertow is pulling me down',
  'past the harbour, past the doubt',
  'into something soft and slow',
  '',
  'So let the quiet take the wheel',
  'let the tape hiss fill the room',
  'every echo that you feel',
  'is a door back home to you',
  '',
  'And when the morning finds the shore',
  'we will not be here at all',
  'just the hum of something more',
  'and the slow light on the wall',
];

// returns [{ time(sec), text }] spread across the track duration
export const getLyrics = (song) => {
  const dur = song?.dur || 200;
  const n = SAMPLE_LYRICS.length;
  return SAMPLE_LYRICS.map((text, i) => ({ time: Math.round((i / n) * dur), text }));
};
