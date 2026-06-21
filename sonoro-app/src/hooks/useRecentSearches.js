import { useCallback, useEffect, useState } from 'react';

// Recent searches are a per-device convenience, not library data: they live in
// localStorage only (feature 006), never on the server. A small module-level store
// keeps every mounted hook instance (Search page, and any future surface) in sync
// within the tab, and a `storage` listener mirrors changes across tabs.

const KEY = 'sonoro.recentSearches';
const MAX = 8;

const subscribers = new Set();

function read() {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((s) => typeof s === 'string') : [];
  } catch {
    return [];
  }
}

function write(next) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private mode / quota — recents are best-effort, so ignore.
  }
  subscribers.forEach((fn) => fn(next));
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) subscribers.forEach((fn) => fn(read()));
  });
}

/**
 * localStorage-backed recent search terms, newest first, de-duplicated
 * case-insensitively and capped at {@link MAX}.
 *
 * @returns {{ recents: string[], add: (q: string) => void, remove: (q: string) => void, clear: () => void }}
 */
export function useRecentSearches() {
  const [recents, setRecents] = useState(read);

  useEffect(() => {
    subscribers.add(setRecents);
    setRecents(read());
    return () => subscribers.delete(setRecents);
  }, []);

  const add = useCallback((q) => {
    const term = (q || '').trim();
    if (term.length < 2) return;
    const lower = term.toLowerCase();
    write([term, ...read().filter((s) => s.toLowerCase() !== lower)].slice(0, MAX));
  }, []);

  const remove = useCallback((q) => {
    const lower = (q || '').trim().toLowerCase();
    write(read().filter((s) => s.toLowerCase() !== lower));
  }, []);

  const clear = useCallback(() => write([]), []);

  return { recents, add, remove, clear };
}

export default useRecentSearches;
