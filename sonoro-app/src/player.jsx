import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { songs, songById } from './data.js';

const PlayerContext = createContext(null);
const LS_KEY = 'sonoro_player_v1';

const load = () => {
  try { return JSON.parse(localStorage.getItem(LS_KEY)) || {}; }
  catch { return {}; }
};

export function PlayerProvider({ children }) {
  const saved = load();
  const [queue, setQueue] = useState(saved.queue?.length ? saved.queue : ['s1', 's2', 's3', 's4', 's5']);
  const [index, setIndex] = useState(saved.index ?? 0);
  const [isPlaying, setIsPlaying] = useState(saved.isPlaying ?? false);
  const [progress, setProgress] = useState(saved.progress ?? 80); // seconds
  const [volume, setVolume] = useState(saved.volume ?? 0.6);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [liked, setLiked] = useState(() => new Set(songs.filter((s) => s.liked).map((s) => s.id)));
  const [queueOpen, setQueueOpen] = useState(false);
  const toggleQueue = useCallback(() => setQueueOpen((o) => !o), []);

  const current = songById(queue[index]) || songById('s1');

  // advance progress while playing (simulated playback)
  const timer = useRef(null);
  useEffect(() => {
    clearInterval(timer.current);
    if (isPlaying) {
      timer.current = setInterval(() => {
        setProgress((p) => {
          if (p + 1 >= current.dur) { handleNext(); return 0; }
          return p + 1;
        });
      }, 1000);
    }
    return () => clearInterval(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, current?.id]);

  // persist
  useEffect(() => {
    localStorage.setItem(LS_KEY, JSON.stringify({ queue, index, isPlaying, progress, volume }));
  }, [queue, index, isPlaying, progress, volume]);

  const playQueue = useCallback((ids, startIndex = 0) => {
    setQueue(ids);
    setIndex(startIndex);
    setProgress(0);
    setIsPlaying(true);
  }, []);

  const playTrack = useCallback((id, contextIds) => {
    const ids = contextIds && contextIds.length ? contextIds : [id];
    const start = Math.max(0, ids.indexOf(id));
    playQueue(ids, start);
  }, [playQueue]);

  const toggle = useCallback(() => setIsPlaying((p) => !p), []);

  function handleNext() {
    setProgress(0);
    setIndex((i) => (i + 1) % queue.length);
  }
  const next = useCallback(handleNext, [queue.length]);
  const prev = useCallback(() => {
    setProgress(0);
    setIndex((i) => (i - 1 + queue.length) % queue.length);
  }, [queue.length]);

  const seek = useCallback((sec) => setProgress(Math.max(0, Math.min(sec, current.dur))), [current?.dur]);

  const addToQueue = useCallback((id) => setQueue((q) => [...q, id]), []);
  const removeFromQueue = useCallback((qIndex) => setQueue((q) => q.filter((_, i) => i !== qIndex)), []);
  const moveInQueue = useCallback((from, to) => setQueue((q) => {
    if (from === to || from < 0 || to < 0 || from >= q.length || to >= q.length) return q;
    const a = [...q]; const [m] = a.splice(from, 1); a.splice(to, 0, m); return a;
  }), []);
  const clearQueue = useCallback(() => setQueue((q) => q.slice(0, index + 1)), [index]);
  const jumpTo = useCallback((qIndex) => { setIndex(qIndex); setProgress(0); setIsPlaying(true); }, []);

  const toggleLike = useCallback((id) => {
    setLiked((prev) => {
      const n = new Set(prev);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  }, []);
  const isLiked = useCallback((id) => liked.has(id), [liked]);

  const value = {
    queue, index, current, isPlaying, progress, volume, shuffle, repeat,
    playQueue, playTrack, toggle, next, prev, seek, setVolume,
    setShuffle, setRepeat, addToQueue, removeFromQueue, moveInQueue, clearQueue, jumpTo, toggleLike, isLiked, liked,
    queueOpen, setQueueOpen, toggleQueue,
  };

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}

export const usePlayer = () => {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer must be used within PlayerProvider');
  return ctx;
};
