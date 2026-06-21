import { Outlet } from 'react-router-dom';
import SidebarRail from './SidebarRail.jsx';
import TopBar from './TopBar.jsx';
import PlayerBar from './PlayerBar.jsx';
import QueueDrawer from './QueueDrawer.jsx';
import PlaylistEditor from '../pages/PlaylistEditor.jsx';
import NowPlaying from '../pages/NowPlaying.jsx';
import { useStore } from '../store.jsx';
import { usePlayer } from '../player.jsx';

export default function Layout() {
  const { editor } = useStore();
  const { fullscreen } = usePlayer();
  return (
    <div className="app-shell">
      <SidebarRail />
      <div className="main">
        <TopBar />
        <div className="main-scroll">
          {/* keep the routed page mounted; overlay the editor in-place */}
          <div style={{ display: editor.open ? 'none' : 'block' }}><Outlet /></div>
          {editor.open && <PlaylistEditor />}
        </div>
      </div>
      <QueueDrawer />
      {/* Full-width bar pinned to the bottom, above the sidebar and queue panel. */}
      <PlayerBar />
      {/* Full-screen player as an in-place overlay (no route change → no page remount). */}
      {fullscreen && <NowPlaying />}
    </div>
  );
}
