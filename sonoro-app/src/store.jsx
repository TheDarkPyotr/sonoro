import { createContext, useContext, useState, useEffect, useCallback } from 'react';

// A fully-functional no-op default so store consumers (e.g. the player, favorite buttons)
// work when rendered outside a StoreProvider — chiefly in isolated unit tests. The real
// provider in main.jsx always supplies the live value in the running app.
const DEFAULT_STORE = {
  theme: 'sonoro', setTheme: () => {},
  folders: [], addFolder: () => {}, renameFolder: () => {},
  playlistsVersion: 0, bumpPlaylists: () => {},
  favoritesVersion: 0, bumpFavorites: () => {},
  editor: { open: false, mode: null, playlistId: null },
  openPlaylistEditor: () => {}, openAddTracks: () => {}, closeEditor: () => {},
};

const Ctx = createContext(DEFAULT_STORE);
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

  // ---- playlists changed signal (feature 004) ----
  // Bumped after any create/delete so playlist-list consumers (the sidebar) refetch the
  // real server state. Playlists themselves live on Jellyfin — no mock store here.
  const [playlistsVersion, setPlaylistsVersion] = useState(0);
  const bumpPlaylists = useCallback(() => setPlaylistsVersion((v) => v + 1), []);

  // ---- favorites changed signal (feature 006) ----
  // Bumped after any like/unlike (player bar, track rows, the Liked Songs page) so the
  // "Liked Songs" smart playlist and its sidebar count refetch the real server state.
  const [favoritesVersion, setFavoritesVersion] = useState(0);
  const bumpFavorites = useCallback(() => setFavoritesVersion((v) => v + 1), []);

  // ---- in-place playlist editor (feature 004) ----
  // `mode: 'create'` builds a new playlist; `mode: 'edit'` adds tracks to `playlistId`.
  // The editor owns its own draft state; the store only tracks open/mode/target.
  const [editor, setEditor] = useState({ open: false, mode: null, playlistId: null });

  const openPlaylistEditor = useCallback(
    () => setEditor({ open: true, mode: 'create', playlistId: null }),
    [],
  );
  const openAddTracks = useCallback(
    (playlistId) => setEditor({ open: true, mode: 'edit', playlistId }),
    [],
  );
  const closeEditor = useCallback(
    () => setEditor({ open: false, mode: null, playlistId: null }),
    [],
  );

  const value = {
    theme, setTheme,
    folders, addFolder, renameFolder,
    playlistsVersion, bumpPlaylists,
    favoritesVersion, bumpFavorites,
    editor, openPlaylistEditor, openAddTracks, closeEditor,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useStore = () => useContext(Ctx);
