import { Link } from 'react-router-dom';
import { useMemo, useRef } from 'react';
import Icon from '../components/Icon.jsx';
import Art from '../components/Art.jsx';
import { AlbumCard, ArtistCard, FeatureCard } from '../components/MediaCard.jsx';
import { FavoriteButton } from '../components/FavoriteButton.jsx';
import { ArtistLink } from '../components/EntityLink.jsx';
import { library, imageUrl } from '../api/library.js';
import { playlists as playlistsApi } from '../api/playlists.js';
import { usePlayer } from '../player.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { Loading, ErrorState } from '../components/AsyncState.jsx';
import HomeEmpty from './HomeEmpty.jsx';

const ROW = 16; // items fetched per discovery row

// Horizontal carousel row with arrow navigation. `w` is the per-item width (px).
function Section({ title, sub, children, w = 184 }) {
  const trackRef = useRef(null);
  const scrollBy = (dir) => {
    const el = trackRef.current;
    if (!el) return;
    const amount = Math.max(el.clientWidth * 0.8, (w + 18) * 2);
    el.scrollBy({ left: dir * amount, behavior: 'smooth' });
  };
  return (
    <div className="caro">
      <div className="section-head">
        <div>
          {sub && <div className="mono" style={{ fontSize: 10.5, letterSpacing: '0.18em', color: 'var(--faint)', textTransform: 'uppercase', marginBottom: 4 }}>{sub}</div>}
          <h2 className="section-title">{title}</h2>
        </div>
        <div className="caro__nav">
          <button className="caro__btn" aria-label="Previous" onClick={() => scrollBy(-1)}><Icon name="chevronLeft" size={18} /></button>
          <button className="caro__btn" aria-label="Next" onClick={() => scrollBy(1)}><Icon name="chevronRight" size={18} /></button>
          <Link className="see-all" style={{ marginLeft: 8 }} to="/music">Show all</Link>
        </div>
      </div>
      <div className="caro__track" ref={trackRef}>
        {children.map((c, i) => <div className="caro__cell" style={{ width: w }} key={i}>{c}</div>)}
      </div>
    </div>
  );
}

// Fetch all five discovery rows + the user's playlists for quick tiles. allSettled so one
// failed row doesn't blank the page (FR-013); a hard error only when every row fails.
function loadHome() {
  return Promise.allSettled([
    library.listAlbums({ sort: 'mostPlayed', limit: ROW }),
    library.listAlbums({ sort: 'random', limit: ROW }),
    library.listAlbums({ sort: 'newlyAdded', limit: ROW }),
    library.listAlbums({ sort: 'recentlyReleased', limit: ROW }),
    library.listArtists({ sort: 'random', limit: ROW }),
    playlistsApi.list(),
  ]).then((r) => {
    const ok = (i) => (r[i].status === 'fulfilled' ? r[i].value : null);
    const rows = [ok(0), ok(1), ok(2), ok(3), ok(4)];
    if (rows.every((x) => x === null)) throw r[0].reason; // server unreachable
    const page = (v) => v ?? { items: [], total: 0 };
    return {
      mostPlayed: page(ok(0)),
      explore: page(ok(1)),
      newlyAdded: page(ok(2)),
      recentlyReleased: page(ok(3)),
      artists: page(ok(4)),
      playlists: ok(5)?.items ?? [],
    };
  });
}

// Home / Discover — a cinematic spotlight + five distinct rows built from the real library
// (FR-001..FR-013, US1/US2/US3). No mock catalog content (Principle II).
export default function Home() {
  const { playTracks } = usePlayer();
  const { loading, error, data, retry } = useAsync(loadHome, []);

  // Rotating spotlight: re-picked on every Home mount (no persistence) from the random pool,
  // so it generally differs across visits (FR-005, SC-002). Stable within a mount.
  const feature = useMemo(() => {
    if (!data) return null;
    const fromArtists = data.artists.items.length > 0;
    const pool = fromArtists ? data.artists.items : data.explore.items;
    if (!pool.length) return null;
    const item = pool[Math.floor(Math.random() * pool.length)];
    return { item, kind: fromArtists ? 'artist' : 'album' };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  if (loading) return <Loading label="Loading your library…" />;
  if (error) return <ErrorState error={error} onRetry={retry} />;

  const { mostPlayed, explore, newlyAdded, recentlyReleased, artists, playlists } = data;
  const rowsEmpty = [mostPlayed, explore, newlyAdded, recentlyReleased, artists].every((p) => p.items.length === 0);
  if (rowsEmpty && playlists.length === 0) return <HomeEmpty />;

  // Resolve an album/artist to its tracks and start playback via the shared player (FR-007).
  const playAlbum = async (album) => {
    try {
      const a = await library.getAlbum(album.id);
      if (a.tracks?.length) playTracks(a.tracks, 0);
    } catch { /* graceful: do nothing on failure */ }
  };
  const playArtist = async (artist) => {
    try {
      const a = await library.getArtist(artist.id);
      if (a.albums?.[0]) await playAlbum(a.albums[0]);
    } catch { /* ignore */ }
  };
  const playFeature = () => {
    if (!feature) return;
    return feature.kind === 'album' ? playAlbum(feature.item) : playArtist(feature.item);
  };

  const featureBg = feature?.item.hasPrimaryImage ? imageUrl(feature.item.id, { maxWidth: 1200 }) : null;
  const featureTo = feature ? (feature.kind === 'album' ? `/album/${feature.item.id}` : `/artist/${feature.item.id}`) : '#';

  // Quick-access tiles: Liked Songs + playlists + recent albums (8 total).
  const quickTiles = [
    { id: 'liked', title: 'Liked Songs', to: '/favorites', liked: true },
    ...playlists.map((p) => ({ id: p.id, title: p.name, to: `/playlist/${p.id}`, hasPrimaryImage: p.hasPrimaryImage })),
    ...newlyAdded.items.map((a) => ({ id: a.id, title: a.name, to: `/album/${a.id}`, hasPrimaryImage: a.hasPrimaryImage })),
  ].slice(0, 8);

  return (
    <div>
      <div className="page" style={{ paddingTop: 18 }}>
        {feature && (
          <div className="spotlight">
            {featureBg && <div className="spotlight__bg" style={{ backgroundImage: `url(${featureBg})` }} />}
            <div className="spotlight__veil" />
            <div className="spotlight__top">
              <FavoriteButton id={feature.item.id} isFavorite={feature.item.isFavorite} kind={feature.kind} className="spotlight__fav" />
            </div>
            <div className="spotlight__body">
              <div className="eyebrow" style={{ marginBottom: 12 }}>From your library</div>
              <h1 className="display spotlight__title">{feature.item.name}</h1>
              <div className="spotlight__sub">
                {feature.kind === 'album'
                  ? <ArtistLink id={feature.item.artistId} name={feature.item.artistName} fallback="Album" className="link-sub" />
                  : 'Artist'}
              </div>
              <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginTop: 20 }}>
                <button className="play-btn spotlight__play" aria-label={`Play ${feature.item.name}`} onClick={playFeature}><Icon name="play" size={20} /></button>
                <Link className="btn btn--ghost" style={{ padding: '13px 24px' }} to={featureTo}>{feature.kind === 'album' ? 'View album' : 'View artist'}</Link>
              </div>
            </div>
          </div>
        )}

        {quickTiles.length > 1 && (
          <div className="qtiles">
            {quickTiles.map((t) => (
              <Link key={t.id} to={t.to} className="qtile">
                {t.liked ? (
                  <div className="qtile__art qtile__art--liked"><Icon name="heartFill" size={22} /></div>
                ) : (
                  <Art src={t.hasPrimaryImage ? imageUrl(t.id, { maxWidth: 120 }) : null} alt={t.title} round={0} className="qtile__art" />
                )}
                <span className="qtile__title">{t.title}</span>
              </Link>
            ))}
          </div>
        )}

        {mostPlayed.items.length > 0 && (
          <Section title="Most played" w={184}>
            {mostPlayed.items.map((a) => <AlbumCard key={a.id} album={a} onPlay={playAlbum} />)}
          </Section>
        )}

        {artists.items.length > 0 && (
          <Section title="Recommended artists" sub="Based on your listening" w={160}>
            {artists.items.map((a) => <ArtistCard key={a.id} artist={a} onPlay={playArtist} />)}
          </Section>
        )}

        {newlyAdded.items.length > 0 && (
          <Section title="Newly added releases" sub="New music" w={184}>
            {newlyAdded.items.map((a) => <AlbumCard key={a.id} album={a} sub={a.year ? String(a.year) : undefined} onPlay={playAlbum} />)}
          </Section>
        )}

        {recentlyReleased.items.length > 0 && (
          recentlyReleased.items.length >= 3 ? (
            <>
              <div className="section-head">
                <div>
                  <div className="mono" style={{ fontSize: 10.5, letterSpacing: '0.18em', color: 'var(--faint)', textTransform: 'uppercase', marginBottom: 4 }}>New music</div>
                  <h2 className="section-title">Recently released</h2>
                </div>
                <Link className="see-all" to="/music">Show all</Link>
              </div>
              <div className="feat-grid">
                {recentlyReleased.items.slice(0, 6).map((a, i) => (
                  <FeatureCard key={a.id} album={a} kind={i % 3 === 0 ? 'Single' : 'Album'} onPlay={playAlbum} />
                ))}
              </div>
            </>
          ) : (
            <Section title="Recently released" sub="New music" w={184}>
              {recentlyReleased.items.map((a) => <AlbumCard key={a.id} album={a} sub={a.year ? String(a.year) : undefined} onPlay={playAlbum} />)}
            </Section>
          )
        )}

        {explore.items.length > 0 && (
          <Section title="Explore from your library" w={184}>
            {explore.items.map((a) => <AlbumCard key={a.id} album={a} onPlay={playAlbum} />)}
          </Section>
        )}
      </div>
    </div>
  );
}
