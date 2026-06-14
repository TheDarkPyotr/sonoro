import { createContext, useContext, useState, useEffect, useCallback } from 'react';

const Ctx = createContext(null);
const THEME_KEY = 'sonoro_theme';

export function StoreProvider({ children }) {
  // ---- theme ----
  const [theme, setThemeState] = useState(() => localStorage.getItem(THEME_KEY) || 'sonoro');
  useEffect(() => {
    document.documentElement.dataset.theme = theme === 'sonoro' ? '' : theme;
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);
  const setTheme = useCallback((t) => setThemeState(t), []);

  // ---- user-created folders ----
  const [folders, setFolders] = useState([]);
  const addFolder = useCallback(() => {
    setFolders((f) => [{ id: 'f' + Date.now(), name: 'New Folder' }, ...f]);
  }, []);
  const renameFolder = useCallback((id, name) => {
    setFolders((f) => f.map((x) => (x.id === id ? { ...x, name } : x)));
  }, []);

  // ---- user-created playlists ----
  const [userPlaylists, setUserPlaylists] = useState([]);
  // tracks the user added to ANY playlist (library or user), keyed by playlist id
  const [extraTracks, setExtraTracks] = useState({});

  const addTrackToPlaylist = useCallback((pid, tid) => {
    setUserPlaylists((ps) => ps.map((p) => (p.id === pid
      ? { ...p, trackIds: [...new Set([...p.trackIds, tid])] } : p)));
    setExtraTracks((m) => ({ ...m, [pid]: [...new Set([...(m[pid] || []), tid])] }));
  }, []);

  const createPlaylistWithTrack = useCallback((tid, folderId = null, name) => {
    const id = 'up' + Date.now();
    setUserPlaylists((p) => [{ id, name: name || 'New Playlist', title: name || 'New Playlist', desc: '', seed: 'np' + id, owner: 'Alex', folderId, trackIds: tid ? [tid] : [] }, ...p]);
    return id;
  }, []);

  // ---- in-place playlist editor ----
  const [editor, setEditor] = useState({ open: false });
  const [draft, setDraft] = useState(null);

  const openPlaylistEditor = useCallback(() => {
    setDraft({ name: 'My Playlist', desc: '', seed: 'np' + Date.now(), trackIds: [] });
    setEditor({ open: true });
  }, []);
  const closeEditor = useCallback(() => setEditor({ open: false }), []);
  const updateDraft = useCallback((patch) => setDraft((d) => ({ ...d, ...patch })), []);
  const toggleDraftTrack = useCallback((id) => {
    setDraft((d) => ({
      ...d,
      trackIds: d.trackIds.includes(id) ? d.trackIds.filter((x) => x !== id) : [...d.trackIds, id],
    }));
  }, []);
  const addAlbumToDraft = useCallback((trackIds) => {
    setDraft((d) => ({ ...d, trackIds: [...new Set([...d.trackIds, ...trackIds])] }));
  }, []);
  const savePlaylist = useCallback(() => {
    setUserPlaylists((p) => [{ ...draft, id: 'up' + Date.now(), owner: 'Alex' }, ...p]);
    setEditor({ open: false });
  }, [draft]);

  const value = {
    theme, setTheme,
    folders, addFolder, renameFolder,
    userPlaylists, extraTracks, addTrackToPlaylist, createPlaylistWithTrack,
    editor, draft, openPlaylistEditor, closeEditor, updateDraft, toggleDraftTrack, addAlbumToDraft, savePlaylist,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useStore = () => {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useStore must be used within StoreProvider');
  return ctx;
};
