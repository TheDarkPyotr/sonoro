import { Routes, Route } from 'react-router-dom';
import ProtectedRoute from './auth/ProtectedRoute.jsx';
import Layout from './components/Layout.jsx';
import Onboarding from './pages/Onboarding.jsx';
import Login from './pages/Login.jsx';
import Home from './pages/Home.jsx';
import Music from './pages/Music.jsx';
import Album from './pages/Album.jsx';
import Artist from './pages/Artist.jsx';
import Playlist from './pages/Playlist.jsx';
import Favorites from './pages/Favorites.jsx';
import Search from './pages/Search.jsx';
import Settings from './pages/Settings.jsx';

export default function App() {
  return (
    <Routes>
      {/* Auth flow — no app shell */}
      <Route path="/onboarding" element={<Onboarding />} />
      <Route path="/login" element={<Login />} />

      {/* Everything below requires an authenticated session (FR-008). */}
      <Route element={<ProtectedRoute />}>
        {/* Main app — sidebar + persistent player bar. The full-screen player is an
            in-place overlay rendered by Layout (player state), not a route, so toggling
            it never remounts the page underneath. */}
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/music" element={<Music />} />
          <Route path="/album/:id" element={<Album />} />
          <Route path="/artist/:id" element={<Artist />} />
          <Route path="/playlist/:id" element={<Playlist />} />
          <Route path="/favorites" element={<Favorites />} />
          <Route path="/search" element={<Search />} />
          <Route path="/settings" element={<Settings />} />
        </Route>
      </Route>
    </Routes>
  );
}
