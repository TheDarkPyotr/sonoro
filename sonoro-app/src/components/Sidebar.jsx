import { NavLink } from 'react-router-dom';
import Icon from './Icon.jsx';
import { Logo } from './Cover.jsx';
import Cover from './Cover.jsx';
import { playlists } from '../data.js';

const navCls = ({ isActive }) => 'nav-item' + (isActive ? ' nav-item--active' : '');

export default function Sidebar() {
  return (
    <aside className="sidebar">
      <div className="sidebar__logo">
        <Logo />
        <span>Sonoro</span>
      </div>

      <NavLink to="/search" className="sb-search" style={{ textDecoration: 'none' }}>
        <Icon name="search" size={16} />
        Search
        <kbd>⌘K</kbd>
      </NavLink>

      <div className="nav-group__label">Menu</div>
      <NavLink to="/" end className={navCls}><span className="nav-item__bar" /><Icon name="home" size={19} />Home</NavLink>
      <NavLink to="/music" className={navCls}><span className="nav-item__bar" /><Icon name="compass" size={19} />Discover</NavLink>
      <NavLink to="/search" className={navCls}><span className="nav-item__bar" /><Icon name="radio" size={19} />Radio</NavLink>

      <div className="nav-group__label">Library</div>
      <NavLink to="/music" className={navCls}><span className="nav-item__bar" /><Icon name="music" size={19} />Songs</NavLink>
      <NavLink to="/music" className={navCls}><span className="nav-item__bar" /><Icon name="grid" size={19} />Albums</NavLink>
      <NavLink to="/favorites" className={navCls}><span className="nav-item__bar" /><Icon name="heart" size={19} />Favorites</NavLink>

      <div className="nav-group__label">Playlists <Icon name="plus" size={14} style={{ color: 'var(--acc)' }} /></div>
      {playlists.map((p) => (
        <NavLink key={p.id} to={`/playlist/${p.id}`} className="nav-pl">
          <Cover seed={p.seed} kind="playlist" round={5} />
          {p.title}
        </NavLink>
      ))}

      <NavLink to="/settings" className={navCls} style={{ marginTop: 'auto' }}>
        <span className="nav-item__bar" /><Icon name="settings" size={19} />Settings
      </NavLink>
    </aside>
  );
}
