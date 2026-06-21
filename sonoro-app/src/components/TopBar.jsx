import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Icon from './Icon.jsx';
import Art from './Art.jsx';
import { usePlayer } from '../player.jsx';
import { useSearch } from '../hooks/useSearch.js';
import { library, imageUrl } from '../api/library.js';

export default function TopBar() {
  const nav = useNavigate();
  const { playTrack } = usePlayer();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  
  const { data, loading, error } = useSearch(q, { limit: 5 });

  useEffect(() => {
    const onClick = (e) => { if (wrap.current && !wrap.current.contains(e.target)) setOpen(false); };
    window.addEventListener('mousedown', onClick);
    return () => window.removeEventListener('mousedown', onClick);
  }, []);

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

  const query = q.trim();
  const hasResults = data && (data.artists.length || data.albums.length || data.tracks.length || data.playlists.length);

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

        {open && query.length >= 2 && (
          <div className="search-pop">
            {loading && <div className="search-pop__item">Searching...</div>}
            {error && <div className="search-pop__item">Error searching: {error.message}</div>}
            
            {!loading && !error && !hasResults && <div className="search-pop__empty">No matches for “{query}”. Press Enter to search everything.</div>}

            {data?.tracks.length > 0 && <div className="search-pop__label">Songs</div>}
            {data?.tracks.map((s) => (
              <button key={s.id} className="search-pop__item" onClick={() => pick(() => playTrack(s.id, data.tracks))}>
                <Art src={s.hasPrimaryImage ? imageUrl(s.id) : null} alt={s.name} round={6} style={{ width: 36, height: 36 }} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="search-pop__title">{s.name}</div>
                  <div className="search-pop__sub">{s.artistName}</div>
                </div>
                <Icon name="play" size={14} style={{ color: 'var(--acc)' }} />
              </button>
            ))}

            {data?.albums.length > 0 && <div className="search-pop__label">Albums</div>}
            {data?.albums.map((a) => (
              <button key={a.id} className="search-pop__item" onClick={() => pick(() => nav(`/album/${a.id}`))}>
                <Art src={a.hasPrimaryImage ? imageUrl(a.id) : null} alt={a.name} round={6} style={{ width: 36, height: 36 }} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="search-pop__title">{a.name}</div>
                  <div className="search-pop__sub">Album · {a.artistName}</div>
                </div>
              </button>
            ))}

            {data?.artists.length > 0 && <div className="search-pop__label">Artists</div>}
            {data?.artists.map((a) => (
              <button key={a.id} className="search-pop__item" onClick={() => pick(() => nav(`/artist/${a.id}`))}>
                <Art src={a.hasPrimaryImage ? imageUrl(a.id) : null} alt={a.name} round={999} style={{ width: 36, height: 36, borderRadius: '50%' }} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="search-pop__title">{a.name}</div>
                  <div className="search-pop__sub">Artist</div>
                </div>
              </button>
            ))}

            {data?.playlists.length > 0 && <div className="search-pop__label">Playlists</div>}
            {data?.playlists.map((p) => (
              <button key={p.id} className="search-pop__item" onClick={() => pick(() => nav(`/playlist/${p.id}`))}>
                <Art src={p.hasPrimaryImage ? imageUrl(p.id) : null} alt={p.name} round={6} style={{ width: 36, height: 36 }} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="search-pop__title">{p.name}</div>
                  <div className="search-pop__sub">Playlist · {p.trackCount} tracks</div>
                </div>
              </button>
            ))}

            {hasResults && (
              <button className="search-pop__foot" onClick={goFull}>
                <Icon name="search" size={13} /> See all results for “{query}” <span style={{ marginLeft: 'auto', opacity: 0.7 }}>Enter ↵</span>
              </button>
            )}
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
