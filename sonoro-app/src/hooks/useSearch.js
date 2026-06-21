import { useEffect, useState, useRef } from 'react';
import { library } from '../api/library';

// Drop entries that repeat an `id`. The discovery plugin can inject a stub whose id
// collides with a real library hit; duplicate ids break React keys *and* silently
// misresolve queue indexing (playTrack's findIndex always lands on the first match).
function dedupeById(items) {
  if (!Array.isArray(items)) return items;
  const seen = new Set();
  return items.filter((it) => {
    if (it?.id == null) return true;
    if (seen.has(it.id)) return false;
    seen.add(it.id);
    return true;
  });
}

function normalizeResults(data) {
  if (!data) return data;
  return {
    ...data,
    artists: dedupeById(data.artists),
    albums: dedupeById(data.albums),
    tracks: dedupeById(data.tracks),
    playlists: dedupeById(data.playlists),
  };
}

/**
 * Perform a debounced search against the platform-wide search API.
 * 
 * Debounces at ~250ms, requires at least 2 characters to trigger, and discards stale
 * results if a newer query completes first.
 */
export function useSearch(q, { limit } = {}) {
  const [state, setState] = useState({ loading: false, error: null, data: null });
  const latestQuery = useRef(q);

  useEffect(() => {
    if (q.trim().length < 2) {
      setState({ loading: false, error: null, data: null });
      return;
    }

    let cancelled = false;
    latestQuery.current = q;
    setState((prev) => ({ ...prev, loading: true }));

    const handler = setTimeout(async () => {
      try {
        const data = await library.search(q, { limit });
        if (!cancelled && latestQuery.current === q) {
          setState({ loading: false, error: null, data: normalizeResults(data) });
        }
      } catch (error) {
        if (!cancelled && latestQuery.current === q) {
          setState({ loading: false, error, data: null });
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(handler);
    };
  }, [q, limit]);

  return state;
}
