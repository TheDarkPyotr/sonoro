import { Outlet } from 'react-router-dom';
import SidebarRail from './SidebarRail.jsx';
import TopBar from './TopBar.jsx';
import PlayerBar from './PlayerBar.jsx';
import QueueDrawer from './QueueDrawer.jsx';
import PlaylistEditor from '../pages/PlaylistEditor.jsx';
import { useStore } from '../store.jsx';

export default function Layout() {
  const { editor } = useStore();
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
        <PlayerBar />
      </div>
      <QueueDrawer />
    </div>
  );
}
