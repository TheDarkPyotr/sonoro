import { useState, useRef, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import Art from '../components/Art.jsx';
import Icon from '../components/Icon.jsx';
import { AlbumCard, ArtistCard } from '../components/MediaCard.jsx';
import { FavoriteButton } from '../components/FavoriteButton.jsx';
import { library, imageUrl } from '../api/library.js';
import { useAsync } from '../hooks/useAsync.js';
import { usePlayer } from '../player.jsx';
import { Loading, ErrorState, Empty } from '../components/AsyncState.jsx';

// ---- helpers ----------------------------------------------------------------------

function fmtMs(ms) {
  if (ms == null) return '--:--';
  const total = Math.round(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

// Popular list: fetch a generous set once, reveal a few rows at a time via "Show more".
const POPULAR_FETCH = 20;   // top tracks loaded for the artist (backend caps at 50)
const POPULAR_INITIAL = 5;  // rows shown before expanding
const POPULAR_STEP = 5;     // rows revealed per "Show more"

// Fisher–Yates: a fresh randomized copy, so the hero Shuffle randomizes the first track too
// (the player's own shuffle ref updates a render later, so we can't rely on it this tick).
function shuffled(arr) {
  const r = [...arr];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

// Release-type classification from track count (real data; Jellyfin doesn't tag types).
// 1 = Single, 2–6 = EP, 7+ (or unknown) = Album → the "Albums" tab.
function isShortRelease(album) {
  const n = album.trackCount;
  return n != null && n >= 1 && n <= 6;
}

// Horizontal carousel row (same structure as Home's Section) with arrow navigation and an
// optional "Show all" link. `w` is the per-item width (px).
function Section({ title, sub, seeAllTo, children, w = 168 }) {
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
          <button className="caro__btn" aria-label="Scroll left" onClick={() => scrollBy(-1)}><Icon name="chevronLeft" size={18} /></button>
          <button className="caro__btn" aria-label="Scroll right" onClick={() => scrollBy(1)}><Icon name="chevronRight" size={18} /></button>
          {seeAllTo && <Link className="see-all" style={{ marginLeft: 8 }} to={seeAllTo}>Show all</Link>}
        </div>
      </div>
      <div className="caro__track" ref={trackRef}>
        {children.map((c, i) => <div className="caro__cell" style={{ width: w }} key={i}>{c}</div>)}
      </div>
    </div>
  );
}

// One Popular track row: rank, title, optional play count, duration. Click plays it within the
// Popular list (the list becomes the queue) via the shared player (FR-004).
function PopularRow({ track, rank, cover, onPlay }) {
  const { current, isPlaying, toggle } = usePlayer();
  const active = current && current.id === track.id;
  const handle = () => (active ? toggle() : onPlay());
  return (
    <div className={'track' + (active ? ' track--active' : '')} style={{ gridTemplateColumns: '24px 1fr auto 52px', gap: 12 }} onDoubleClick={handle}>
      <button className="track__index" style={{ background: 'none' }} onClick={handle}
        aria-label={active && isPlaying ? `Pause ${track.name}` : `Play ${track.name}`}>
        {active && isPlaying ? <Icon name="pause" size={13} style={{ color: 'var(--acc)' }} />
          : active ? <Icon name="play" size={13} style={{ color: 'var(--acc)' }} /> : rank}
      </button>
      <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
        <Art src={cover} alt="" round={6} style={{ width: 38, height: 38, flexShrink: 0 }} />
        <div className="track__title" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{track.name}</div>
      </div>
      <span className="track__meta" style={{ textAlign: 'right', minWidth: 64 }}>
        {track.playCount > 0 ? `${track.playCount.toLocaleString()} plays` : ''}
      </span>
      <span className="track__meta" style={{ textAlign: 'right' }}>{fmtMs(track.durationMs)}</span>
    </div>
  );
}

// Progressively load the three section sub-routes after the core detail resolves. Each settles
// independently so a slow or failed section never blocks the page (FR-010, SC-003).
function useArtistSections(id) {
  const [sections, setSections] = useState({ topTracks: null, similar: null, appearsOn: null });
  useEffect(() => {
    let alive = true;
    setSections({ topTracks: null, similar: null, appearsOn: null });
    const set = (key, value) => alive && setSections((s) => ({ ...s, [key]: value }));
    library.getArtistTopTracks(id, { limit: POPULAR_FETCH }).then((r) => set('topTracks', r.items), () => set('topTracks', []));
    library.getArtistSimilar(id).then((r) => set('similar', r.items), () => set('similar', []));
    library.getArtistAppearsOn(id).then((r) => set('appearsOn', r.items), () => set('appearsOn', []));
    return () => { alive = false; };
  }, [id]);
  return sections;
}

// ---- page -------------------------------------------------------------------------

// A single artist surface: hero (play/shuffle/follow), Popular tracks, tabbed discography,
// About, "Fans also like" and "Appears On". All data is real Jellyfin data (Principle II);
// every section degrades to nothing when its data is absent (FR-001..FR-014, US1–US5).
export default function Artist() {
  const { id } = useParams();
  const { loading, error, data: artist, retry } = useAsync(() => library.getArtist(id), [id]);
  const { playTracks, toggleShuffle, shuffle, current, isPlaying, toggle } = usePlayer();
  const { topTracks, similar, appearsOn } = useArtistSections(id);
  const [discTab, setDiscTab] = useState('albums'); // 'albums' | 'singles'
  const [showAllDisc, setShowAllDisc] = useState(false);
  const [popularVisible, setPopularVisible] = useState(POPULAR_INITIAL);
  useEffect(() => { setPopularVisible(POPULAR_INITIAL); }, [id]); // collapse when switching artists

  if (loading) return <Loading label="Loading artist…" />;
  if (error) {
    if (error.code === 'not_found') {
      return <div className="page"><Empty title="Artist not found" sub="This artist may have been removed from your library." /></div>;
    }
    return <ErrorState error={error} onRetry={retry} />;
  }

  // Hero image: backdrop → primary → seeded placeholder.
  const heroSrc = artist.hasBackdrop
    ? imageUrl(artist.id, { type: 'Backdrop', maxWidth: 1600 })
    : artist.hasPrimaryImage
      ? imageUrl(artist.id, { maxWidth: 1200 })
      : null;

  // Queue for the hero Play/Shuffle: prefer the loaded Popular tracks; else the first album's.
  const topQueue = (topTracks || []).map((t) => ({
    id: t.id, name: t.name, artistName: t.artistName || artist.name, artistId: t.artistId || artist.id,
    albumId: t.albumId, durationMs: t.durationMs, hasAlbumImage: t.hasAlbumImage,
  }));
  const hasPlayable = topQueue.length > 0 || artist.albums.length > 0;
  const playingThisArtist = current && topQueue.some((t) => t.id === current.id);

  const startQueue = async () => {
    if (topQueue.length) return topQueue;
    // Fall back to the first album's tracks (full album context), like Home's playArtist.
    try {
      const a = await library.getAlbum(artist.albums[0].id);
      return (a.tracks || []).map((t) => ({
        id: t.id, name: t.name, artistName: t.artistName, artistId: t.artistId || a.artistId,
        albumId: a.id, albumName: a.name, durationMs: t.durationMs, hasAlbumImage: a.hasPrimaryImage,
      }));
    } catch { return []; }
  };
  const playArtist = async () => {
    if (playingThisArtist) { toggle(); return; }
    const q = await startQueue();
    if (q.length) playTracks(q, 0);
  };
  const shuffleArtist = async () => {
    const q = await startQueue();
    if (!q.length) return;
    if (!shuffle) toggleShuffle();
    playTracks(shuffled(q), 0);
  };
  const playPopularFrom = (i) => playTracks(topQueue, i);

  // The thumbnail next to a Popular track is its album cover (never the artist photo); a
  // missing album image falls back to the seeded placeholder via <Art>.
  const popularCover = (t) => (t.hasAlbumImage && t.albumId ? imageUrl(t.albumId, { maxWidth: 80 }) : null);

  // Discography: tab-filtered, optionally collapsed to one row's worth.
  const discAll = artist.albums.filter((a) => (discTab === 'singles' ? isShortRelease(a) : !isShortRelease(a)));
  const disc = showAllDisc ? discAll : discAll.slice(0, 8);
  const hasSingles = artist.albums.some(isShortRelease);
  const hasAlbums = artist.albums.some((a) => !isShortRelease(a));

  const hasAbout = !!(artist.overview || (artist.genres && artist.genres.length));

  return (
    <div>
      {/* Hero */}
      <div className="artist-hero">
        <Art src={heroSrc} alt="" round={0} className="artist-hero__bg" />
        <div className="artist-hero__veil" />
        <div className="artist-hero__body">
          <div className="eyebrow" style={{ marginBottom: 10 }}>Artist</div>
          <h1 className="display artist-hero__title">{artist.name}</h1>
          <div className="artist-hero__actions">
            <button className="play-btn" style={{ width: 56, height: 56 }} onClick={playArtist} disabled={!hasPlayable}
              aria-label={playingThisArtist && isPlaying ? `Pause ${artist.name}` : `Play ${artist.name}`}>
              <Icon name={playingThisArtist && isPlaying ? 'pause' : 'play'} size={22} />
            </button>
            <button className="icon-btn" onClick={shuffleArtist} disabled={!hasPlayable}
              aria-label={`Shuffle ${artist.name}`} title="Shuffle">
              <Icon name="shuffle" size={20} />
            </button>
            <FavoriteButton id={artist.id} isFavorite={artist.isFavorite} kind="artist" className="icon-btn" />
          </div>
        </div>
      </div>

      <div className="page" style={{ paddingTop: 22 }}>
        {/* Popular */}
        {topTracks && topTracks.length > 0 && (
          <>
            <div className="section-head"><h2 className="section-title">Popular</h2></div>
            <div className="tracklist" style={{ marginBottom: 4 }}>
              {topTracks.slice(0, popularVisible).map((t, i) => (
                <PopularRow key={t.id} track={t} rank={i + 1} cover={popularCover(t)} onPlay={() => playPopularFrom(i)} />
              ))}
            </div>
            {topTracks.length > POPULAR_INITIAL && (
              <button
                className="popular-more"
                aria-expanded={popularVisible >= topTracks.length}
                onClick={() => setPopularVisible((n) => (n >= topTracks.length ? POPULAR_INITIAL : Math.min(n + POPULAR_STEP, topTracks.length)))}
              >
                {popularVisible >= topTracks.length ? 'Show less' : 'Show more'}
              </button>
            )}
          </>
        )}

        {/* Discography */}
        {artist.albums.length > 0 && (
          <section style={{ marginTop: 30 }}>
            <div className="section-head" style={{ alignItems: 'flex-end' }}>
              <h2 className="section-title">Discography</h2>
              {discAll.length > 8 && (
                <button className="see-all" onClick={() => setShowAllDisc((v) => !v)}>{showAllDisc ? 'Show less' : 'Show all'}</button>
              )}
            </div>
            {hasSingles && hasAlbums && (
              <div className="chips" style={{ margin: '4px 0 16px' }}>
                <button className={'chip' + (discTab === 'albums' ? ' chip--active' : '')} onClick={() => { setDiscTab('albums'); setShowAllDisc(false); }} aria-pressed={discTab === 'albums'}>Albums</button>
                <button className={'chip' + (discTab === 'singles' ? ' chip--active' : '')} onClick={() => { setDiscTab('singles'); setShowAllDisc(false); }} aria-pressed={discTab === 'singles'}>Singles &amp; EPs</button>
              </div>
            )}
            {disc.length === 0 ? (
              <Empty title="No releases" sub="Nothing in this category yet." />
            ) : (
              <div className="grid grid--4">
                {disc.map((a) => <AlbumCard key={a.id} album={a} sub={a.year ? String(a.year) : (isShortRelease(a) ? 'Single' : 'Album')} />)}
              </div>
            )}
          </section>
        )}

        {/* About */}
        {hasAbout && (
          <section style={{ marginTop: 34 }}>
            <div className="section-head"><h2 className="section-title">About</h2></div>
            <div className="artist-about">
              {(artist.hasPrimaryImage || artist.hasBackdrop) && (
                <Art src={artist.hasPrimaryImage ? imageUrl(artist.id, { maxWidth: 600 }) : heroSrc} alt={artist.name} round={12} className="artist-about__img" />
              )}
              <div>
                {artist.overview && <p className="artist-about__bio">{artist.overview}</p>}
                {artist.genres && artist.genres.length > 0 && (
                  <div className="chips" style={{ marginTop: 14 }}>
                    {artist.genres.map((g) => <span key={g} className="chip" style={{ cursor: 'default' }}>{g}</span>)}
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Fans also like */}
        {similar && similar.length > 0 && (
          <div style={{ marginTop: 26 }}>
            <Section title="Fans also like" w={160}>
              {similar.map((a) => <ArtistCard key={a.id} artist={a} />)}
            </Section>
          </div>
        )}

        {/* Appears On */}
        {appearsOn && appearsOn.length > 0 && (
          <div style={{ marginTop: 26 }}>
            <Section title="Appears On" w={168}>
              {appearsOn.map((a) => <AlbumCard key={a.id} album={a} sub={a.year ? String(a.year) : 'Album'} />)}
            </Section>
          </div>
        )}
      </div>
    </div>
  );
}
