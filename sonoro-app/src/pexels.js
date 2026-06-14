// ---------------------------------------------------------------------------
// Pexels client — fetches real stock imagery at runtime.
// Docs: https://www.pexels.com/api/documentation/
//   GET https://api.pexels.com/v1/search?query=…&per_page=…&orientation=…
//   header: Authorization: <API_KEY>
// Strategy: one request per *query term* (per_page up to 80) fills a whole
//   category; results are cached in localStorage so covers don't re-fetch.
//   A per-item key hashes into the returned array so different albums/artists
//   that share a query term still get different photos.
// Rate limit: 200 req/hour, 20k/month — caching keeps us far under it.
// ---------------------------------------------------------------------------

import { useState, useEffect } from 'react';

const API_KEY = 'pscMlvCPPhMGMQefT7ztPJb1ndFYS8RY6HlBWUUgAnXxnlAgTkqcuLmt';
const ENDPOINT = 'https://api.pexels.com/v1/search';
const LS_KEY = 'sonoro_pexels_v2';

// persistent cache: { [query]: Photo[] }  (Photo = trimmed pexels record)
let cache = {};
try { cache = JSON.parse(localStorage.getItem(LS_KEY)) || {}; } catch { cache = {}; }
const save = () => { try { localStorage.setItem(LS_KEY, JSON.stringify(cache)); } catch { /* quota */ } };

const inflight = new Map(); // query -> Promise
const subs = new Set();     // listeners notified when new photos arrive
export const onPexels = (fn) => { subs.add(fn); return () => subs.delete(fn); };
const notify = () => subs.forEach((fn) => fn());

function hash(str = '') {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return Math.abs(h);
}

const trim = (p) => ({
  id: p.id,
  tiny: p.src.tiny,
  medium: p.src.medium,
  large: p.src.large,
  large2x: p.src.large2x,
  portrait: p.src.portrait,
  landscape: p.src.landscape,
  avg: p.avg_color,
  alt: p.alt,
  photographer: p.photographer,
  url: p.url,
});

function fetchQuery(query, { perPage = 30, orientation } = {}) {
  if (cache[query]) return Promise.resolve(cache[query]);
  if (inflight.has(query)) return inflight.get(query);

  const params = new URLSearchParams({ query, per_page: String(perPage) });
  if (orientation) params.set('orientation', orientation);

  const req = fetch(`${ENDPOINT}?${params}`, { headers: { Authorization: API_KEY } })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error('pexels ' + r.status))))
    .then((json) => {
      const photos = (json.photos || []).map(trim);
      cache[query] = photos;
      save();
      notify();
      return photos;
    })
    .catch((err) => { console.warn('[pexels]', query, err.message); return []; })
    .finally(() => inflight.delete(query));

  inflight.set(query, req);
  return req;
}

// Synchronous read from cache (null if not loaded yet).
export function peek(query, key = '', field = 'medium') {
  const photos = cache[query];
  if (!photos || !photos.length) return null;
  const p = photos[hash(query + '|' + key) % photos.length];
  return { url: p[field] || p.medium, avg: p.avg, alt: p.alt, photographer: p.photographer, link: p.url };
}

// Kick off a fetch (idempotent). Returns a promise of the resolved photo.
export function ensure(query, key = '', { orientation, field = 'medium' } = {}) {
  return fetchQuery(query, { orientation }).then(() => peek(query, key, field));
}

export { API_KEY };

// ---------------------------------------------------------------------------
// React hooks + content-kind → query mapping
// ---------------------------------------------------------------------------
const QUERY = {
  album: { q: 'abstract texture art', orientation: 'square' },
  artist: { q: 'musician portrait studio', orientation: 'square' },
  playlist: { q: 'concert lights mood', orientation: 'square' },
  genre: { q: 'colorful abstract gradient', orientation: 'square' },
  // full backgrounds / headers
  bg: { q: 'dark sound waves abstract', orientation: 'landscape' },
  vinyl: { q: 'vinyl record turntable', orientation: 'landscape' },
  header: { q: 'concert stage lights crowd', orientation: 'landscape' },
};

// Resolve one photo for (query, key); re-renders when it arrives.
export function usePexels(query, key = '', { orientation, field = 'medium' } = {}) {
  const [photo, setPhoto] = useState(() => (query ? peek(query, key, field) : null));
  useEffect(() => {
    if (!query) { setPhoto(null); return; }
    let alive = true;
    const sync = () => { if (alive) setPhoto(peek(query, key, field)); };
    sync();
    ensure(query, key, { orientation, field }).then(sync);
    const off = onPexels(sync);
    return () => { alive = false; off(); };
  }, [query, key, orientation, field]);
  return photo;
}

// Convenience: map a content kind to a query and return just the image URL.
export function usePexelsImage(kind = 'album', key = '', field = 'medium') {
  const conf = QUERY[kind] || QUERY.album;
  const photo = usePexels(conf.q, key, { orientation: conf.orientation, field });
  return photo ? (photo.url || null) : null;
}

export { QUERY };
