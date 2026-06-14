import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Cover from '../components/Cover.jsx';
import Icon from '../components/Icon.jsx';
import TrackRow from '../components/TrackRow.jsx';
import AlbumCard from '../components/AlbumCard.jsx';
import { usePlayer } from '../player.jsx';
import { songs, albums, artists, artistName, genres } from '../data.js';

export default function Search() {
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  useEffect(() => { const p = params.get('q'); if (p != null) setQ(p); }, [params]);
  const { playQueue } = usePlayer();
  const query = q.trim().toLowerCase();

  const songHits = songs.filter((s) => s.title.toLowerCase().includes(query) || artistName(s.artistId).toLowerCase().includes(query));
  const albumHits = albums.filter((a) => a.title.toLowerCase().includes(query));
  const artistHits = artists.filter((a) => a.name.toLowerCase().includes(query));
  const top = artistHits[0] || albumHits[0] || null;

  return (
    <div className="page">
      <div className="input" style={{ display: 'flex', alignItems: 'center', gap: 12, height: 56, borderColor: q ? 'var(--acc)' : 'var(--line)', boxShadow: q ? '0 0 0 3px var(--acc-glow)' : 'none', marginBottom: 26 }}>
        <Icon name="search" size={20} style={{ color: q ? 'var(--acc)' : 'var(--faint)' }} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search albums, artists, songs and playlists…" autoFocus
          style={{ flex: 1, background: 'none', border: 'none', outline: 'none', color: 'var(--text)', fontSize: 16 }} />
        {q && <button onClick={() => setQ('')} style={{ color: 'var(--faint)' }}><Icon name="x" size={18} /></button>}
      </div>

      {!query ? (
        <>
          <div className="section-head" style={{ marginTop: 0 }}><h2 className="section-title">Recent searches</h2><span className="see-all">Clear</span></div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 30 }}>
            {['Vera Lune', 'late night', 'Tidal', 'jazz'].map((r) => (
              <button key={r} className="chip" onClick={() => setQ(r)}>{r} <Icon name="x" size={12} /></button>
            ))}
          </div>
          <h2 className="section-title" style={{ marginBottom: 14 }}>Browse all</h2>
          <div className="grid grid--4">
            {genres.map((g) => (
              <Link key={g.name} to={`/search?q=${encodeURIComponent(g.name)}`} className="genre-tile">
                <Cover seed={g.name} kind="genre" round={0} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
                <div className="genre-tile__scrim" />
                <div className="genre-tile__body">
                  <div className="display" style={{ fontWeight: 700, fontSize: 19, color: '#fff' }}>{g.name}</div>
                  <div style={{ color: 'rgba(255,255,255,0.78)', fontSize: 11.5, marginTop: 3 }}>{g.count} tracks</div>
                </div>
              </Link>
            ))}
          </div>
        </>
      ) : (
        <>
          <div style={{ display: 'flex', gap: 22, borderBottom: '1px solid var(--line)', marginBottom: 20 }}>
            {['All', 'Songs', 'Albums', 'Artists', 'Playlists'].map((t, i) => (
              <span key={t} style={{ paddingBottom: 11, fontSize: 13.5, color: i === 0 ? 'var(--acc)' : 'var(--muted)', fontWeight: i === 0 ? 600 : 400, borderBottom: i === 0 ? '2px solid var(--acc)' : '2px solid transparent', cursor: 'pointer' }}>{t}</span>
            ))}
          </div>
          <div className="grid" style={{ gridTemplateColumns: '340px 1fr', gap: 24 }}>
            <div>
              <div className="label" style={{ marginBottom: 12 }}>Top result</div>
              {top ? (
                <div style={{ background: 'var(--panel)', border: '1px solid var(--line-2)', borderRadius: 16, padding: 22 }}>
                  <Cover seed={top.seed} round={99} style={{ width: 96, height: 96, marginBottom: 16 }} />
                  <div className="display" style={{ fontWeight: 700, fontSize: 28 }}>{top.name || top.title}</div>
                  <div style={{ color: 'var(--muted)', fontSize: 13, marginTop: 4 }}>{top.name ? `Artist · ${top.listeners} listeners` : 'Album'}</div>
                  <Link to={top.name ? `/artist/${top.id}` : `/album/${top.id}`} className="btn btn--accent" style={{ marginTop: 16, padding: '9px 22px' }}>Open</Link>
                </div>
              ) : <div style={{ color: 'var(--muted)', fontSize: 14 }}>No top result.</div>}
            </div>
            <div>
              <div className="label" style={{ marginBottom: 12 }}>Songs</div>
              {songHits.length ? songHits.slice(0, 5).map((t, i) => <TrackRow key={t.id} track={t} n={i + 1} contextIds={songHits.map((s) => s.id)} columns="album" />)
                : <div style={{ color: 'var(--muted)', fontSize: 14 }}>No songs match.</div>}
            </div>
          </div>

          {albumHits.length > 0 && (
            <>
              <div className="label" style={{ margin: '24px 0 12px' }}>Albums</div>
              <div className="grid grid--6">{albumHits.map((a) => <AlbumCard key={a.id} album={a} />)}</div>
            </>
          )}
        </>
      )}
    </div>
  );
}
