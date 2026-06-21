/**
 * Client-side ranking for the "Top result" (feature 006 derives it on the client — no
 * backend ranking). Scores every result against the query, highest score wins, with a
 * stable kind tie-break.
 *
 * Match tiers (best → worst): exact name === query > name starts with query >
 * a word in the name starts with query > name contains query > no textual match.
 * Within a tier, kind decides: artist > album > playlist > track.
 */

/** Lowercase + strip diacritics so "Bjork" matches "Björk". */
function normalize(s) {
  return (s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase();
}

const KIND_RANK = { artist: 4, album: 3, playlist: 2, track: 1 };

function matchScore(name, q) {
  const n = normalize(name);
  if (!n || !q) return 0;
  if (n === q) return 4;
  if (n.startsWith(q)) return 3;
  if (n.split(/\s+/).some((w) => w.startsWith(q))) return 2;
  if (n.includes(q)) return 1;
  return 0;
}

export function topResult(results, query = '') {
  if (!results) return null;
  const { artists = [], albums = [], playlists = [], tracks = [] } = results;

  const all = [
    ...artists.map((a) => ({ ...a, kind: 'artist' })),
    ...albums.map((a) => ({ ...a, kind: 'album' })),
    ...playlists.map((p) => ({ ...p, kind: 'playlist' })),
    ...tracks.map((t) => ({ ...t, kind: 'track' })),
  ];
  if (all.length === 0) return null;

  const q = normalize(query);

  return all
    .map((item) => ({ item, score: matchScore(item.name, q) }))
    .sort((a, b) => b.score - a.score || KIND_RANK[b.item.kind] - KIND_RANK[a.item.kind])[0]
    .item;
}

export default topResult;
