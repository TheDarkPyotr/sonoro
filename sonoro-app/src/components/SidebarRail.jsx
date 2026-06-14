import { useState, useEffect, useRef, useMemo } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import Icon from './Icon.jsx';
import Cover, { Logo } from './Cover.jsx';
import { usePlayer } from '../player.jsx';
import { useStore } from '../store.jsx';
import { playlists } from '../data.js';

const LS_KEY = 'sonoro_nav_expanded';
const LS_W = 'sonoro_nav_width';
const WMIN = 224, WMAX = 460, COLLAPSE_AT = 168, EXPAND_AT = 132;
const clampW = (w) => Math.max(WMIN, Math.min(WMAX, w));

const PRIMARY = [
  { to: '/', end: true, icon: 'home', label: 'Home' },
  { to: '/search', icon: 'search', label: 'Search' },
  { to: '/music', icon: 'compass', label: 'Discover' },
  { to: '/favorites', icon: 'sparkle', label: 'Made For You' },
];

const THEMES = [
  { id: 'sonoro', label: 'Warm', dot: '#ccff00' },
  { id: 'flat', label: 'Techy', dot: '#3b82f6' },
  { id: 'light', label: 'Light', dot: '#e7e9ee' },
];

const FILTERS = ['All', 'Playlists', 'Albums', 'Artists'];

export default function SidebarRail() {
  const nav = useNavigate();
  const { toggleQueue, queueOpen, current, isPlaying, queue } = usePlayer();
  const { folders, addFolder, userPlaylists, openPlaylistEditor, theme, setTheme } = useStore();

  const [exp, setExp] = useState(() => {
    try { return JSON.parse(localStorage.getItem(LS_KEY)) ?? true; } catch { return true; }
  });
  const [width, setWidth] = useState(() => {
    try { return clampW(JSON.parse(localStorage.getItem(LS_W)) || 280); } catch { return 280; }
  });
  const [dragging, setDragging] = useState(false);
  const asideRef = useRef(null);
  const [filter, setFilter] = useState('All');
  const [sortAZ, setSortAZ] = useState(false);
  const [find, setFind] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [anchor, setAnchor] = useState(null);
  const addRef = useRef(null);

  useEffect(() => { localStorage.setItem(LS_KEY, JSON.stringify(exp)); }, [exp]);
  useEffect(() => { localStorage.setItem(LS_W, JSON.stringify(width)); }, [width]);

  // ── drag-to-resize the sidebar ──
  useEffect(() => {
    if (!dragging) return;
    const onMove = (e) => {
      const left = asideRef.current?.getBoundingClientRect().left ?? 0;
      const w = e.clientX - left;
      if (w < COLLAPSE_AT) { setExp(false); }
      else { setExp(true); setWidth(clampW(w)); }
    };
    const onUp = () => setDragging(false);
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'col-resize';
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [dragging]);

  // collapsed: drag handle to the right past EXPAND_AT to re-expand
  const onHandleDown = (e) => { e.preventDefault(); setDragging(true); };

  useEffect(() => {
    if (!addOpen) return;
    const onClick = (e) => { if (addRef.current && !addRef.current.contains(e.target)) setAddOpen(false); };
    const onKey = (e) => e.key === 'Escape' && setAddOpen(false);
    window.addEventListener('mousedown', onClick);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('mousedown', onClick); window.removeEventListener('keydown', onKey); };
  }, [addOpen]);

  // playlists shown in the library list (filter + search + sort)
  const library = useMemo(() => {
    let list = [...userPlaylists, ...playlists];
    if (find.trim()) list = list.filter((p) => p.title.toLowerCase().includes(find.trim().toLowerCase()));
    if (sortAZ) list = [...list].sort((a, b) => a.title.localeCompare(b.title));
    return list;
  }, [userPlaylists, find, sortAZ]);

  const showPlaylists = filter === 'All' || filter === 'Playlists';
  const showFolders = filter === 'All' || filter === 'Playlists';

  // "playing from" indicator
  const activeIn = (ids) => isPlaying && ids?.includes(current.id);

  const openAdd = () => {
    const r = addRef.current.getBoundingClientRect();
    const width = 240;
    const left = exp ? Math.max(12, r.right - width) : r.right + 12;
    setAnchor({ left, top: r.bottom + 8, width });
    setAddOpen((v) => !v);
  };
  const onCreate = (kind) => { setAddOpen(false); kind === 'folder' ? addFolder() : openPlaylistEditor(); };

  const navCls = ({ isActive }) => 'nv-item' + (isActive ? ' nv-item--active' : '');

  return (
    <aside ref={asideRef} className={'nv' + (exp ? ' nv--exp' : '') + (dragging ? ' nv--dragging' : '')}
      style={exp ? { width } : undefined}>
      {/* drag-to-resize handle on the right edge */}
      <div className="nv-resize" onPointerDown={onHandleDown} title="Drag to resize" role="separator" aria-orientation="vertical">
        <span className="nv-resize__grip" />
      </div>
      {/* ── header ── */}
      <div className="nv-head">
        <NavLink to="/" end className="nv-logo" data-tip="Sonoro">
          <span className="nv-logo__mark"><Logo size={24} /></span>
          <span className="nv-logo__brand">Sonoro</span>
        </NavLink>
        <button className="nv-collapse" onClick={() => setExp((v) => !v)}
          title={exp ? 'Collapse' : 'Expand'} aria-label={exp ? 'Collapse menu' : 'Expand menu'}>
          <Icon name="panel" size={18} />
        </button>
      </div>

      {/* ── account chip ── */}
      <button className="nv-profile" onClick={() => nav('/settings')} data-tip="Alex · Premium">
        <span className="nv-profile__av"><span className="avatar" /></span>
        <span className="nv-profile__meta">
          <span className="nv-profile__name">Alex</span>
          <span className="nv-profile__plan">Premium · media.home.lan</span>
        </span>
        <Icon name="chevronDown" size={15} className="nv-profile__chev" />
      </button>

      {/* ── primary nav ── */}
      <nav className="nv-primary">
        {PRIMARY.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className={navCls} data-tip={n.label}>
            <span className="nv-item__bar" />
            <Icon name={n.icon} size={20} />
            <span className="nv-item__label">{n.label}</span>
          </NavLink>
        ))}
        <button className={'nv-item' + (queueOpen ? ' nv-item--active' : '')} onClick={toggleQueue} data-tip="Queue">
          <span className="nv-item__bar" />
          <Icon name="queue" size={20} />
          <span className="nv-item__label">Queue</span>
          {queue.length > 0 && <span className="nv-badge">{queue.length}</span>}
        </button>
      </nav>

      {/* ── library ── */}
      <section className="nv-lib">
        <div className="nv-lib__head">
          <button className="nv-lib__title" data-tip="Your Library" onClick={() => !exp && setExp(true)}>
            <Icon name="music" size={19} />
            <span className="nv-item__label">Your Library</span>
          </button>
          <div className="nv-lib__tools">
            <button className="nv-mini" title="Sort A–Z" onClick={() => setSortAZ((v) => !v)} style={{ color: sortAZ ? 'var(--acc)' : undefined }}><Icon name="sort" size={17} /></button>
            <div className="nv-add" ref={addRef}>
              <button className={'nv-mini' + (addOpen ? ' nv-mini--on' : '')} title="Create" onClick={openAdd}><Icon name="plus" size={18} /></button>
            </div>
          </div>
        </div>

        {/* filters (expanded) */}
        <div className="nv-chips">
          {FILTERS.map((f) => (
            <button key={f} className={'nv-chip' + (filter === f ? ' nv-chip--on' : '')} onClick={() => setFilter(f)}>{f}</button>
          ))}
        </div>

        {/* search in library (expanded) */}
        <div className="nv-find">
          <Icon name="search" size={15} />
          <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search in Your Library" />
          {find && <button onClick={() => setFind('')}><Icon name="x" size={14} /></button>}
        </div>

        <div className="nv-scroll">
          {/* pinned: liked songs */}
          {(filter === 'All' || filter === 'Playlists') && (
            <NavLink to="/favorites" className={navCls + ' nv-row'} data-tip="Liked Songs">
              <span className="nv-row__art nv-row__art--liked"><Icon name="heartFill" size={18} /></span>
              <span className="nv-row__meta">
                <span className="nv-row__title">Liked Songs</span>
                <span className="nv-row__sub"><Icon name="pin" size={11} /> Playlist · auto</span>
              </span>
            </NavLink>
          )}

          {/* folders */}
          {showFolders && folders.map((f) => (
            <div key={f.id} className="nv-row" data-tip={f.name}>
              <span className="nv-row__art nv-row__art--folder"><Icon name="folder" size={18} /></span>
              <span className="nv-row__meta">
                <span className="nv-row__title">{f.name}</span>
                <span className="nv-row__sub">Folder</span>
              </span>
            </div>
          ))}

          {/* playlists */}
          {showPlaylists && library.map((p) => {
            const playing = activeIn(p.trackIds);
            return (
              <NavLink key={p.id} to={`/playlist/${p.id}`} className={({ isActive }) => 'nv-row' + (isActive ? ' nv-row--active' : '')} data-tip={p.title}>
                <span className="nv-row__art"><Cover seed={p.seed} kind="playlist" round={8} style={{ width: 44, height: 44 }} /></span>
                <span className="nv-row__meta">
                  <span className="nv-row__title" style={playing ? { color: 'var(--acc)' } : undefined}>{p.title}</span>
                  <span className="nv-row__sub">Playlist · {p.trackIds.length} songs</span>
                </span>
                {playing && <span className="nv-eq"><i /><i /><i /></span>}
              </NavLink>
            );
          })}

          {filter === 'Albums' && <div className="nv-empty">Browse albums in <NavLink to="/music" style={{ color: 'var(--acc)' }}>Discover</NavLink>.</div>}
          {filter === 'Artists' && <div className="nv-empty">Your followed artists appear here.</div>}
        </div>
      </section>

      {/* ── footer ── */}
      <div className="nv-foot">
        <div className="nv-theme" data-tip="Theme">
          {THEMES.map((t) => (
            <button key={t.id} className={'nv-theme__btn' + (theme === t.id ? ' nv-theme__btn--on' : '')}
              onClick={() => setTheme(t.id)} title={t.label}>
              <span className="nv-theme__dot" style={{ background: t.dot }} />
              <span className="nv-item__label">{t.label}</span>
            </button>
          ))}
        </div>
        <NavLink to="/settings" className={navCls} data-tip="Settings">
          <span className="nv-item__bar" />
          <Icon name="settings" size={20} />
          <span className="nv-item__label">Settings</span>
        </NavLink>
      </div>

      {/* create popover (fixed → visible even when collapsed) */}
      {addOpen && anchor && (
        <div className="add-menu" role="menu" style={{ position: 'fixed', left: anchor.left, top: anchor.top, width: anchor.width }}>
          <button className="add-menu__item" onClick={() => onCreate('playlist')}>
            <Icon name="music" size={17} />
            <div><div className="add-menu__title">Playlist</div><div className="add-menu__sub">Build a list of tracks</div></div>
          </button>
          <button className="add-menu__item" onClick={() => onCreate('folder')}>
            <Icon name="folder" size={17} />
            <div><div className="add-menu__title">Folder</div><div className="add-menu__sub">Group playlists together</div></div>
          </button>
        </div>
      )}
    </aside>
  );
}
