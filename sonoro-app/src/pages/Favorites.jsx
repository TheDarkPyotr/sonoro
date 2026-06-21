import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import Icon from '../components/Icon.jsx';
import Art from '../components/Art.jsx';
import { favorites } from '../api/favorites.js';
import { imageUrl } from '../api/library.js';
import { ArtistLink, AlbumLink } from '../components/EntityLink.jsx';
import { usePlayer } from '../player.jsx';
import { useStore } from '../store.jsx';
import { Loading, ErrorState, Empty } from '../components/AsyncState.jsx';

function fmtMs(ms) {
  if (ms == null) return '--:--';
  const total = Math.round(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function fmtTotal(ms) {
  const total = Math.round((ms || 0) / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  if (h > 0) return `${h} hr ${m} min`;
  return `${m} min`;
}

// Fisher–Yates copy — start "Shuffle play" in a random order without touching the player's
// global shuffle toggle.
function shuffled(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// "Liked Songs" — a smart playlist of the user's Jellyfin favorites (feature 006). The list
// lives on the server; this page is a pure function of it. Likes/unlikes made anywhere bump
// `favoritesVersion`, which triggers a background refresh here (our own unlike updates in
// place to avoid a spinner flash, mirroring the playlist page).
export default function Favorites() {
  const { playTracks, current, isPlaying, toggle } = usePlayer();
  const { favoritesVersion, bumpFavorites } = useStore();

  const [tracks, setTracks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('');

  const load = useCallback(async ({ soft = false } = {}) => {
    if (!soft) { setLoading(true); setError(null); }
    try {
      const data = await favorites.listTracks();
      setTracks(Array.isArray(data) ? data : []);
    } catch (e) {
      if (!soft) setError(e);
    } finally {
      if (!soft) setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // A like/unlike elsewhere (player bar, track rows) → soft refresh. Our own unlike sets
  // selfBump so we don't refetch over the in-place removal we already applied.
  const lastVersion = useRef(favoritesVersion);
  const selfBump = useRef(false);
  useEffect(() => {
    if (favoritesVersion !== lastVersion.current) {
      lastVersion.current = favoritesVersion;
      if (selfBump.current) { selfBump.current = false; return; }
      load({ soft: true });
    }
  }, [favoritesVersion, load]);

  const visible = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return tracks;
    return tracks.filter((t) =>
      [t.name, t.artistName, t.albumName].some((s) => (s || '').toLowerCase().includes(q)));
  }, [tracks, filter]);

  // Queue items carry album context so the player bar / full-screen view show cover art.
  const toQueue = (list) =>
    list.map((t) => ({
      id: t.id,
      name: t.name,
      artistName: t.artistName,
      artistId: t.artistId,
      albumId: t.albumId,
      albumName: t.albumName,
      durationMs: t.durationMs,
    }));

  const likedIds = useMemo(() => new Set(tracks.map((t) => t.id)), [tracks]);
  const playingThis = current && likedIds.has(current.id);
  const totalMs = useMemo(() => tracks.reduce((s, t) => s + (t.durationMs || 0), 0), [tracks]);

  const playAll = () => {
    if (playingThis) { toggle(); return; }
    if (visible.length) playTracks(toQueue(visible), 0);
  };
  const playFrom = (i) => playTracks(toQueue(visible), i);
  const playShuffled = () => { if (visible.length) playTracks(shuffled(toQueue(visible)), 0); };

  // Unlike from this page: drop it optimistically, persist, roll back on failure.
  const unlike = (id) => {
    const prev = tracks;
    setTracks((list) => list.filter((t) => t.id !== id));
    favorites.remove(id)
      .then(() => { selfBump.current = true; bumpFavorites(); })
      .catch(() => setTracks(prev));
  };

  if (loading) return <Loading label="Loading liked songs…" />;
  if (error) return <ErrorState error={error} onRetry={() => load()} />;

  return (
    <div>
      <div style={{ position: 'relative', height: 226, display: 'flex', alignItems: 'flex-end', gap: 24, padding: '32px 34px 26px', background: 'linear-gradient(150deg, #3d2030 0%, #261424 50%, var(--bg) 100%)' }}>
        <div style={{ width: 166, height: 166, borderRadius: 12, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(140deg, var(--acc), #5a7a00)', color: 'var(--acc-ink)', boxShadow: '0 18px 44px rgba(0,0,0,0.5)' }}>
          <Icon name="heartFill" size={54} />
        </div>
        <div style={{ paddingBottom: 8 }}>
          <div className="label" style={{ color: '#eccfe0' }}>Smart playlist</div>
          <h1 className="display" style={{ fontWeight: 700, fontSize: 54, lineHeight: 0.95, margin: '0 0 12px' }}>Liked Songs</h1>
          <div style={{ color: '#eadfe6', fontSize: 13.5 }}>
            {tracks.length} {tracks.length === 1 ? 'song' : 'songs'}
            {tracks.length ? ` · ${fmtTotal(totalMs)}` : ''} · auto-updates
          </div>
        </div>
      </div>

      <div className="page" style={{ paddingTop: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 16 }}>
          <button
            className="play-btn" style={{ width: 54, height: 54 }} onClick={playAll}
            disabled={!visible.length}
            aria-label={playingThis && isPlaying ? 'Pause liked songs' : 'Play liked songs'}
          >
            <Icon name={playingThis && isPlaying ? 'pause' : 'play'} size={20} />
          </button>
          <button className="icon-btn" onClick={playShuffled} disabled={!visible.length} aria-label="Shuffle play" title="Shuffle play">
            <Icon name="shuffle" size={20} />
          </button>
          {tracks.length > 0 && (
            <div className="nv-find" style={{ maxWidth: 240, marginLeft: 'auto' }}>
              <Icon name="search" size={15} />
              <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter liked songs" />
              {filter && <button onClick={() => setFilter('')}><Icon name="x" size={14} /></button>}
            </div>
          )}
        </div>

        {tracks.length === 0 ? (
          <Empty title="No liked songs yet" sub="Tap the ♥ on any track to save it here." />
        ) : visible.length === 0 ? (
          <Empty title="No matches" sub="No liked songs match your filter." />
        ) : (
          <>
            <div className="thead" style={{ gridTemplateColumns: '24px 1.6fr 1fr 40px 52px' }}>
              <span>#</span><span>Title</span><span>Album</span><span style={{ textAlign: 'center' }}>♥</span><span style={{ textAlign: 'right' }}>⏱</span>
            </div>
            <div className="tracklist">
              {visible.map((t, i) => {
                const active = current && current.id === t.id;
                return (
                  <div
                    key={t.id} className={'track' + (active ? ' track--active' : '')}
                    style={{ gridTemplateColumns: '24px 1.6fr 1fr 40px 52px' }}
                    onDoubleClick={() => playFrom(i)}
                  >
                    <button className="track__index" style={{ background: 'none' }} onClick={() => (active ? toggle() : playFrom(i))}
                      aria-label={active && isPlaying ? `Pause ${t.name}` : `Play ${t.name}`}>
                      {active && isPlaying ? <Icon name="pause" size={13} style={{ color: 'var(--acc)' }} />
                        : active ? <Icon name="play" size={13} style={{ color: 'var(--acc)' }} />
                          : i + 1}
                    </button>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
                      <Art src={t.hasPrimaryImage ? imageUrl(t.albumId, { maxWidth: 80 }) : null} alt="" round={6} style={{ width: 38, height: 38, flexShrink: 0 }} />
                      <div style={{ minWidth: 0 }}>
                        <div className="track__title" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.name}</div>
                        <div className="track__sub">
                          <ArtistLink id={t.artistId} name={t.artistName} fallback="Unknown artist" className="link-sub" />
                        </div>
                      </div>
                    </div>
                    <span className="track__sub" style={{ alignSelf: 'center', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      <AlbumLink id={t.albumId} name={t.albumName} className="link-sub" />
                    </span>
                    <button
                      className="icon-btn" style={{ justifySelf: 'center' }} onClick={() => unlike(t.id)}
                      aria-label={`Remove ${t.name} from Liked Songs`} title="Remove from Liked Songs"
                    >
                      <Icon name="heartFill" size={17} style={{ color: 'var(--acc)' }} />
                    </button>
                    <span className="track__meta" style={{ textAlign: 'right' }}>{fmtMs(t.durationMs)}</span>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
