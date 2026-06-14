import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Icon from './Icon.jsx';
import Cover from './Cover.jsx';
import { usePlayer } from '../player.jsx';
import { songs, albums, artists, artistName } from '../data.js';

export default function TopBar() {
  const nav = useNavigate();
  const { playTrack } = usePlayer();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);

  useEffect(() => {
    const onClick = (e) => { if (wrap.current && !wrap.current.contains(e.target)) setOpen(false); };
    window.addEventListener('mousedown', onClick);
    return () => window.removeEventListener('mousedown', onClick);
  }, []);

  const query = q.trim().toLowerCase();
  const songHits = query ? songs.filter((s) => s.title.toLowerCase().includes(query) || artistName(s.artistId).toLowerCase().includes(query)).slice(0, 4) : [];
  const albumHits = query ? albums.filter((a) => a.title.toLowerCase().includes(query)).slice(0, 3) : [];
  const artistHits = query ? artists.filter((a) => a.name.toLowerCase().includes(query)).slice(0, 3) : [];
  const hasResults = songHits.length || albumHits.length || artistHits.length;

  const goFull = () => {
    if (!q.trim()) return;
    nav('/search?q=' + encodeURIComponent(q.trim()));
    setOpen(false);
  };
  const onKeyDown = (e) => {
    if (e.key === 'Enter') goFull();
    else if (e.key === 'Escape') setOpen(false);
  };
  const pick = (fn) => { fn(); setOpen(false); };

  return (
    <div className="home-top">
      <button className="home-top__home" onClick={() => nav('/')} title="Home"><Icon name="home" size={20} /></button>

      <div className="home-search-wrap" ref={wrap}>
        <div className="home-search" onClick={() => setOpen(true)}>
          <Icon name="search" size={20} />
          <input
            value={q}
            onChange={(e) => { setQ(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            placeholder="What do you want to play?"
          />
          <button className="home-search__lib" title="Open search" onClick={(e) => { e.stopPropagation(); goFull(); }}><Icon name="grid" size={17} /></button>
        </div>

        {open && query && (
          <div className="search-pop">
            {!hasResults && <div className="search-pop__empty">No matches for “{q.trim()}”. Press Enter to search everything.</div>}

            {songHits.length > 0 && <div className="search-pop__label">Songs</div>}
            {songHits.map((s) => (
              <button key={s.id} className="search-pop__item" onClick={() => pick(() => playTrack(s.id, songHits.map((x) => x.id)))}>
                <Cover seed={s.title} round={6} style={{ width: 36, height: 36 }} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="search-pop__title">{s.title}</div>
                  <div className="search-pop__sub">{artistName(s.artistId)}</div>
                </div>
                <Icon name="play" size={14} style={{ color: 'var(--acc)' }} />
              </button>
            ))}

            {albumHits.length > 0 && <div className="search-pop__label">Albums</div>}
            {albumHits.map((a) => (
              <button key={a.id} className="search-pop__item" onClick={() => pick(() => nav(`/album/${a.id}`))}>
                <Cover seed={a.seed} round={6} style={{ width: 36, height: 36 }} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="search-pop__title">{a.title}</div>
                  <div className="search-pop__sub">Album · {artistName(a.artistId)}</div>
                </div>
              </button>
            ))}

            {artistHits.length > 0 && <div className="search-pop__label">Artists</div>}
            {artistHits.map((a) => (
              <button key={a.id} className="search-pop__item" onClick={() => pick(() => nav(`/artist/${a.id}`))}>
                <Cover seed={a.seed} kind="artist" round={999} style={{ width: 36, height: 36, borderRadius: '50%' }} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="search-pop__title">{a.name}</div>
                  <div className="search-pop__sub">Artist</div>
                </div>
              </button>
            ))}

            <button className="search-pop__foot" onClick={goFull}>
              <Icon name="search" size={13} /> See all results for “{q.trim()}” <span style={{ marginLeft: 'auto', opacity: 0.7 }}>Enter ↵</span>
            </button>
          </div>
        )}
      </div>

      <div style={{ flex: 1 }} />
      <button className="icon-btn" title="Notifications"><Icon name="radio" size={18} /></button>
      <button className="btn btn--ghost" style={{ padding: '9px 20px' }} onClick={() => nav('/music')}>
        <Icon name="compass" size={16} />Explore
      </button>
    </div>
  );
}
