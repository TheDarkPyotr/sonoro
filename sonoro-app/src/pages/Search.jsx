import { useState, useEffect } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import Art from '../components/Art.jsx';
import SearchResultRow from '../components/SearchResultRow.jsx';
import { AlbumCard, ArtistCard } from '../components/MediaCard.jsx';
import { usePlayer } from '../player.jsx';
import { useSearch } from '../hooks/useSearch.js';
import { useRecentSearches } from '../hooks/useRecentSearches.js';
import { topResult } from '../lib/searchRank.js';
import { imageUrl, library } from '../api/library.js';

// Genres change rarely, so fetch them once per page load and reuse the result across
// remounts (route re-entry, React's dev double-mount). This is what stops the repeated
// `/api/library/genres` calls — the effect below never re-fetches once this resolves.
let genrePromise = null;
function loadGenres() {
  if (!genrePromise) {
    genrePromise = library.listGenres().catch((err) => {
      genrePromise = null; // allow a later retry
      throw err;
    });
  }
  return genrePromise;
}

// Deterministic gradient for genres Jellyfin has no image for — keeps "Browse all"
// free of external/stock art (Constitution Principle II).
function genreGradient(name) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
  const hue = Math.abs(h) % 360;
  return `linear-gradient(135deg, hsl(${hue} 52% 32%), hsl(${(hue + 45) % 360} 48% 19%))`;
}

const TABS = ['All', 'Songs', 'Albums', 'Artists', 'Playlists'];

export default function Search() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const { playTrack } = usePlayer();
  const [q, setQ] = useState(params.get('q') || '');
  const [activeTab, setActiveTab] = useState('All');
  const [genres, setGenres] = useState([]);

  const { recents, add: addRecent, remove: removeRecent, clear: clearRecents } = useRecentSearches();
  const { data, loading, error } = useSearch(q, { limit: 20 });

  const query = q.trim();
  const browsing = query.length < 2;

  // Keep the input in sync when something else navigates to /search?q=… (e.g. the top bar).
  useEffect(() => {
    const next = params.get('q') || '';
    if (next) setQ((cur) => (next !== cur ? next : cur));
  }, [params]);

  // Load genres for "Browse all" only while browsing, and only once.
  useEffect(() => {
    if (!browsing || genres.length) return;
    let alive = true;
    loadGenres().then((g) => { if (alive) setGenres(g); }).catch(() => {});
    return () => { alive = false; };
  }, [browsing, genres.length]);

  const commit = (term) => {
    const t = (term ?? q).trim();
    if (t.length >= 2) addRecent(t);
  };
  const pickTerm = (term) => { setQ(term); addRecent(term); };

  const openTop = () => {
    if (!top) return;
    commit(query);
    if (top.kind === 'artist') nav(`/artist/${top.id}`);
    else if (top.kind === 'album') nav(`/album/${top.id}`);
    else if (top.kind === 'playlist') nav(`/playlist/${top.id}`);
    else playTrack(top.id, data.tracks.map((t) => t.id));
  };

  const top = topResult(data, query);
  const total = data ? data.tracks.length + data.albums.length + data.artists.length + data.playlists.length : 0;
  const showTop = top && activeTab !== 'Songs';

  return (
    <div className="page">
      <div className="input" style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 24 }}>
        <Icon name="search" size={20} style={{ color: q ? 'var(--acc)' : 'var(--faint)' }} />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') commit(); }}
          placeholder="Search albums, artists, songs and playlists…"
          autoFocus
          style={{ flex: 1, background: 'none', border: 'none', outline: 'none', color: 'var(--text)', fontSize: 16 }}
        />
        {q && <button onClick={() => setQ('')} style={{ color: 'var(--faint)' }} aria-label="Clear search"><Icon name="x" size={18} /></button>}
      </div>

      {browsing ? (
        <>
          {recents.length > 0 && (
            <section style={{ marginBottom: 32 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                <h2 className="display" style={{ fontSize: 20, fontWeight: 700 }}>Recent searches</h2>
                <button className="link-btn" onClick={clearRecents}>Clear all</button>
              </div>
              <div className="chips">
                {recents.map((r) => (
                  <div key={r} className="chip chip--recent">
                    <button className="chip__text" onClick={() => pickTerm(r)}>{r}</button>
                    <button className="chip__remove" onClick={() => removeRecent(r)} aria-label={`Remove ${r}`}><Icon name="x" size={11} /></button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {genres.length > 0 && (
            <section>
              <h2 className="display" style={{ fontSize: 20, fontWeight: 700, marginBottom: 14 }}>Browse all</h2>
              <div className="grid grid--4">
                {genres.map((g) => (
                  <button key={g.id} className="genre-tile" onClick={() => pickTerm(g.name)}>
                    {g.hasPrimaryImage
                      ? <img className="genre-tile__img" src={imageUrl(g.id, { maxWidth: 320 })} alt="" loading="lazy" />
                      : <div className="genre-tile__img" style={{ background: genreGradient(g.name) }} />}
                    <div className="genre-tile__scrim" />
                    <div className="genre-tile__body"><div className="genre-tile__name">{g.name}</div></div>
                  </button>
                ))}
              </div>
            </section>
          )}
        </>
      ) : (
        <>
          <div className="chips" style={{ marginBottom: 24 }}>
            {TABS.map((t) => (
              <button key={t} className={`chip ${activeTab === t ? 'chip--active' : ''}`} onClick={() => setActiveTab(t)}>{t}</button>
            ))}
          </div>

          {loading && <div style={{ color: 'var(--muted)' }}>Searching…</div>}
          {error && <div style={{ color: 'var(--muted)' }}>Couldn’t search right now. {error.message}</div>}

          {data && !loading && (
            total === 0 ? (
              <div style={{ color: 'var(--muted)', fontSize: 14 }}>No results for “{query}”.</div>
            ) : (
              <div className="grid" style={{ gridTemplateColumns: showTop ? '340px 1fr' : '1fr', gap: 24, alignItems: 'start' }}>
                {showTop && (
                  <div>
                    <div className="label" style={{ marginBottom: 12 }}>Top result</div>
                    <button className="top-result" onClick={openTop}>
                      <Art
                        src={top.hasPrimaryImage ? imageUrl(top.id, { maxWidth: 320 }) : null}
                        alt={top.name}
                        round={top.kind === 'artist' ? 99 : 8}
                        style={{ width: 96, height: 96, marginBottom: 16, borderRadius: top.kind === 'artist' ? '50%' : '8px' }}
                      />
                      <div className="display" style={{ fontWeight: 700, fontSize: 26, lineHeight: 1.15 }}>{top.name}</div>
                      <div style={{ color: 'var(--muted)', fontSize: 13, marginTop: 6, textTransform: 'capitalize' }}>{top.kind}</div>
                    </button>
                  </div>
                )}

                <div style={{ minWidth: 0 }}>
                  {(activeTab === 'All' || activeTab === 'Songs') && (
                    <Section title="Songs" empty={data.tracks.length === 0}>
                      {(activeTab === 'All' ? data.tracks.slice(0, 6) : data.tracks).map((t) => (
                        <SearchResultRow key={t.id} track={t} contextIds={data.tracks} />
                      ))}
                    </Section>
                  )}

                  {(activeTab === 'All' || activeTab === 'Albums') && (
                    <Section title="Albums" empty={data.albums.length === 0} hideWhenEmptyInAll={activeTab === 'All'}>
                      <div className="grid grid--5">{data.albums.map((a) => <AlbumCard key={a.id} album={a} />)}</div>
                    </Section>
                  )}

                  {(activeTab === 'All' || activeTab === 'Artists') && (
                    <Section title="Artists" empty={data.artists.length === 0} hideWhenEmptyInAll={activeTab === 'All'}>
                      <div className="grid grid--5">{data.artists.map((a) => <ArtistCard key={a.id} artist={a} />)}</div>
                    </Section>
                  )}

                  {(activeTab === 'All' || activeTab === 'Playlists') && (
                    <Section title="Playlists" empty={data.playlists.length === 0} hideWhenEmptyInAll={activeTab === 'All'}>
                      <div className="grid grid--5">
                        {data.playlists.map((p) => (
                          <Link key={p.id} to={`/playlist/${p.id}`} className="card" onClick={() => commit(query)}>
                            <div className="card__art"><Art src={p.hasPrimaryImage ? imageUrl(p.id) : null} alt={p.name} /></div>
                            <div className="card__title">{p.name}</div>
                            <div className="card__sub">{p.trackCount ?? 0} songs</div>
                          </Link>
                        ))}
                      </div>
                    </Section>
                  )}
                </div>
              </div>
            )
          )}
        </>
      )}
    </div>
  );
}

/**
 * A titled results section. When `hideWhenEmptyInAll` is set (the "All" tab), an empty
 * group renders nothing; otherwise an empty group shows a short placeholder so a
 * type-specific tab never looks broken.
 */
function Section({ title, empty, hideWhenEmptyInAll = false, children }) {
  if (empty && hideWhenEmptyInAll) return null;
  return (
    <div style={{ marginBottom: 28 }}>
      <div className="label" style={{ marginBottom: 12 }}>{title}</div>
      {empty ? <div style={{ color: 'var(--muted)', fontSize: 14 }}>No {title.toLowerCase()} match.</div> : children}
    </div>
  );
}
