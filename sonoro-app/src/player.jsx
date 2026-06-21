import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { streamUrl, report } from './api/playback.js';
import { favorites } from './api/favorites.js';
import { library } from './api/library.js';
import { useStore } from './store.jsx';

const PROGRESS_INTERVAL_MS = 10_000; // throttle progress reports to Jellyfin (FR-013)

// Real audio engine (feature 003). One HTMLAudioElement lives here, in a provider mounted
// above the router, so playback and queue survive navigation (Constitution Principle IV).
// This is the single source of truth for every playback surface (FR-008, FR-011).

const PlayerContext = createContext(null);
const VOL_KEY = 'sonoro_volume';

// Fisher–Yates shuffle (returns a new array). Order randomness varies per call — fine for a
// shuffle control (feature 005, research D3).
function shuffleArray(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function loadVolume() {
  try {
    const v = parseFloat(localStorage.getItem(VOL_KEY));
    return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.8;
  } catch {
    return 0.8;
  }
}

export function PlayerProvider({ children }) {
  const { bumpFavorites } = useStore();
  // One audio element for the whole app's lifetime.
  const audioRef = useRef(null);
  if (audioRef.current === null && typeof Audio !== 'undefined') {
    audioRef.current = new Audio();
  }

  const [queue, setQueue] = useState([]); // QueueItem[]
  const [index, setIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [positionSec, setPositionSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [volume, setVolumeState] = useState(loadVolume);
  const [status, setStatus] = useState('idle'); // idle|loading|playing|paused|error
  const [queueOpen, setQueueOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false); // full-screen NowPlaying overlay (in-place, not a route)
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState('off'); // 'off' | 'all' | 'one'
  const [isFavorite, setIsFavorite] = useState(false); // favorite state of the current track
  const [nowPlaying, setNowPlaying] = useState(null); // server metadata for current track (cover/album)

  const current = queue[index] || null;

  // Refs so audio-event handlers (attached once) read the latest queue/index.
  const queueRef = useRef(queue);
  queueRef.current = queue;
  const indexRef = useRef(index);
  indexRef.current = index;
  const playIntentRef = useRef(false);
  // Natural (unshuffled) queue order, captured by playTracks, used to restore on shuffle-off.
  const naturalQueueRef = useRef([]);
  const repeatRef = useRef(repeat);
  repeatRef.current = repeat;
  const shuffleRef = useRef(shuffle);
  shuffleRef.current = shuffle;
  const favRef = useRef(isFavorite);
  favRef.current = isFavorite;

  // For best-effort playback reporting (FR-013).
  const currentRef = useRef(current);
  currentRef.current = current;
  const reportedTrackRef = useRef(null); // track id we've sent "start" for
  const lastProgressRef = useRef(0);
  const posMsRef = useRef(0);

  // Restart the current track from 0 (used by repeat-one and prev-within-track).
  const replayCurrent = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = 0;
    setPositionSec(0);
    playIntentRef.current = true;
    const p = audio.play?.();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  }, []);

  // Move forward one track, honoring repeat-all wrap; stop cleanly at the end when repeat
  // is off. Used by both an explicit "next" and (via advance) end-of-track.
  const moveNext = useCallback(() => {
    const q = queueRef.current;
    const i = indexRef.current;
    if (i + 1 < q.length) {
      playIntentRef.current = true;
      setIndex(i + 1);
    } else if (repeatRef.current === 'all' && q.length) {
      playIntentRef.current = true;
      setIndex(0);
    } else {
      playIntentRef.current = false;
      setIsPlaying(false);
      setStatus('idle');
      setPositionSec(0);
    }
  }, []);

  // Natural end-of-track advance (US1-3): repeat-one replays; otherwise move forward.
  const advance = useCallback(() => {
    if (repeatRef.current === 'one') {
      replayCurrent();
      return;
    }
    moveNext();
  }, [replayCurrent, moveNext]);

  // Attach audio element listeners once.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return undefined;
    audio.volume = volume;

    const onTime = () => {
      const t = audio.currentTime || 0;
      posMsRef.current = Math.round(t * 1000);
      setPositionSec(t);
      // Throttled progress report (best-effort).
      const c = currentRef.current;
      const nowMs = posMsRef.current;
      if (c && nowMs - lastProgressRef.current >= PROGRESS_INTERVAL_MS) {
        lastProgressRef.current = nowMs;
        report({ trackId: c.id, event: 'progress', positionMs: nowMs });
      }
    };
    const onLoaded = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) setDurationSec(audio.duration);
    };
    const onPlay = () => {
      setIsPlaying(true);
      setStatus('playing');
      const c = currentRef.current;
      if (c && reportedTrackRef.current !== c.id) {
        reportedTrackRef.current = c.id;
        lastProgressRef.current = posMsRef.current;
        report({ trackId: c.id, event: 'start', positionMs: posMsRef.current });
      }
    };
    const onPause = () => {
      setIsPlaying(false);
      setStatus((s) => (s === 'error' ? s : 'paused'));
      const c = currentRef.current;
      if (c) report({ trackId: c.id, event: 'progress', positionMs: posMsRef.current });
    };
    const onEnded = () => advance();
    const onError = () => {
      // Unplayable track: surface error and skip to the next playable one in a queue (FR-010).
      setStatus('error');
      const q = queueRef.current;
      const i = indexRef.current;
      if (i + 1 < q.length) { playIntentRef.current = true; setIndex(i + 1); }
    };

    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onLoaded);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);
    return () => {
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onLoaded);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [advance]);

  // Load (and optionally play) whenever the current track changes.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    // Report "stop" for the previously started track when we move off it (FR-013).
    const prevStarted = reportedTrackRef.current;
    if (prevStarted && prevStarted !== current?.id) {
      report({ trackId: prevStarted, event: 'stop', positionMs: posMsRef.current });
      reportedTrackRef.current = null;
    }
    if (!current) {
      audio.pause?.();
      setStatus('idle');
      setPositionSec(0);
      setDurationSec(0);
      return;
    }
    audio.src = streamUrl(current.id);
    setPositionSec(0);
    setDurationSec(current.durationMs ? current.durationMs / 1000 : 0);
    setStatus('loading');
    if (playIntentRef.current) {
      const p = audio.play?.();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id]);

  // Seed the current track's favorite state AND now-playing metadata (cover/album) from the
  // server when the track changes (D8). Queue items vary in shape by enqueuing page — many
  // (e.g. album tracks) carry no album art — so server metadata is the single reliable source
  // for the cover shown on the player bar and full-screen view.
  useEffect(() => {
    const id = current?.id;
    if (!id) { setIsFavorite(false); setNowPlaying(null); return undefined; }
    let cancelled = false;
    setNowPlaying(null); // drop the previous track's art until the new metadata arrives
    // Tolerate a missing/failed metadata fetch — it must never crash playback.
    Promise.resolve(library.getTrack?.(id))
      .then((t) => {
        if (cancelled) return;
        setIsFavorite(Boolean(t?.isFavorite));
        setNowPlaying(t && t.id === id ? t : null);
      })
      .catch(() => { /* leave as-is; the toggle still works */ });
    return () => { cancelled = true; };
  }, [current?.id]);

  // ---- intent API ---------------------------------------------------------
  const playTracks = useCallback((tracks, startIndex = 0) => {
    if (!tracks || !tracks.length) return;
    playIntentRef.current = true;
    const start = Math.max(0, Math.min(startIndex, tracks.length - 1));
    naturalQueueRef.current = tracks;
    if (shuffleRef.current) {
      // Start from the chosen track, randomize the rest after it (FR-001).
      const rest = tracks.filter((_, i) => i !== start);
      setQueue([tracks[start], ...shuffleArray(rest)]);
      setIndex(0);
    } else {
      setQueue(tracks);
      setIndex(start);
    }
  }, []);

  const toggle = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !current) return;
    if (audio.paused) {
      playIntentRef.current = true;
      const p = audio.play?.();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } else {
      playIntentRef.current = false;
      audio.pause?.();
    }
  }, [current]);

  // Explicit next always moves (ignores repeat-one) so the user is never stuck (edge case).
  const next = useCallback(() => moveNext(), [moveNext]);

  const prev = useCallback(() => {
    const audio = audioRef.current;
    if (audio && audio.currentTime > 3) { audio.currentTime = 0; setPositionSec(0); return; }
    const i = indexRef.current;
    if (i > 0) { playIntentRef.current = true; setIndex(i - 1); }
    else if (audio) { audio.currentTime = 0; setPositionSec(0); }
  }, []);

  const seek = useCallback((sec) => {
    const audio = audioRef.current;
    if (!audio) return;
    const s = Math.max(0, sec || 0);
    audio.currentTime = s;
    setPositionSec(s);
  }, []);

  const setVolume = useCallback((v) => {
    const vol = Math.max(0, Math.min(1, v));
    if (audioRef.current) audioRef.current.volume = vol;
    setVolumeState(vol);
    try { localStorage.setItem(VOL_KEY, String(vol)); } catch { /* ignore */ }
  }, []);

  const jumpTo = useCallback((qIndex) => {
    const q = queueRef.current;
    if (qIndex < 0 || qIndex >= q.length) return;
    playIntentRef.current = true;
    setIndex(qIndex);
  }, []);

  // Toggle shuffle (FR-001/FR-002). Turning on randomizes only the upcoming tracks (played
  // history + current track stay put); turning off restores natural order from the current
  // track. The current track id is unchanged either way, so playback is never interrupted.
  const toggleShuffle = useCallback(() => {
    const on = shuffleRef.current;
    const q = queueRef.current;
    const i = indexRef.current;
    const cur = q[i] || null;
    if (!on) {
      const head = q.slice(0, i + 1);
      const tail = shuffleArray(q.slice(i + 1));
      setQueue([...head, ...tail]);
    } else {
      const natural = naturalQueueRef.current?.length ? naturalQueueRef.current : q;
      const newIdx = cur ? Math.max(0, natural.findIndex((t) => t.id === cur.id)) : i;
      setQueue(natural);
      setIndex(newIdx);
    }
    setShuffle(!on);
  }, []);

  // Cycle repeat off → all → one → off (FR-003).
  const cycleRepeat = useCallback(() => {
    setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'));
  }, []);

  // Optimistically toggle the current track's favorite; roll back on failure (FR-006/FR-009,
  // research D8). The API call is outside any state updater (StrictMode-safe).
  const toggleFavorite = useCallback(() => {
    const id = currentRef.current?.id;
    if (!id) return;
    const next = !favRef.current;
    setIsFavorite(next);
    const call = next ? favorites.set(id) : favorites.remove(id);
    // Notify the Liked Songs view + sidebar count; roll back on failure.
    call.then(() => bumpFavorites()).catch(() => setIsFavorite(!next));
  }, [bumpFavorites]);

  const addToQueue = useCallback((track) => setQueue((q) => [...q, track]), []);
  const removeFromQueue = useCallback((qIndex) => setQueue((q) => q.filter((_, i) => i !== qIndex)), []);
  const moveInQueue = useCallback((from, to) => setQueue((q) => {
    if (from === to || from < 0 || to < 0 || from >= q.length || to >= q.length) return q;
    const a = [...q]; const [m] = a.splice(from, 1); a.splice(to, 0, m); return a;
  }), []);
  const clearQueue = useCallback(() => setQueue((q) => q.slice(0, indexRef.current + 1)), []);
  const toggleQueue = useCallback(() => setQueueOpen((o) => !o), []);

  // Full-screen player is an in-place overlay (not a route), so opening/closing it never
  // remounts the page underneath — playback and scroll position are preserved.
  const openFullscreen = useCallback(() => setFullscreen(true), []);
  const closeFullscreen = useCallback(() => setFullscreen(false), []);

  // Play a track by id within a context of full track objects (the top-bar search dropdown
  // and search result rows). Resolves the start index, then defers to playTracks.
  const playTrack = useCallback((trackId, contextTracks = []) => {
    const startIndex = contextTracks.findIndex(t => t.id === trackId);
    if (startIndex === -1) return;
    playTracks(contextTracks, startIndex);
  }, [playTracks]);

  const value = {
    // state
    queue, index, current, isPlaying, positionSec, durationSec, volume, status, queueOpen,
    progress: positionSec, // legacy alias
    shuffle, repeat, isFavorite, nowPlaying, fullscreen,
    // intent
    playTracks, toggle, next, prev, seek, setVolume, jumpTo,
    toggleShuffle, cycleRepeat, toggleFavorite,
    addToQueue, removeFromQueue, moveInQueue, clearQueue,
    setQueueOpen, toggleQueue, openFullscreen, closeFullscreen,
    playTrack,
  };

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}

export const usePlayer = () => {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer must be used within PlayerProvider');
  return ctx;
};
