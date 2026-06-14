import { Link, useNavigate } from 'react-router-dom';
import { useState, useRef } from 'react';
import Icon from '../components/Icon.jsx';
import Cover from '../components/Cover.jsx';
import AlbumCard from '../components/AlbumCard.jsx';
import { usePlayer } from '../player.jsx';
import { useStore } from '../store.jsx';
import { usePexelsImage } from '../pexels.js';
import HomeEmpty from './HomeEmpty.jsx';
import { albums, playlists, artists, mostPlayed, newlyAdded, recentlyReleased, artistName } from '../data.js';

const FILTERS = ['All', 'Music', 'Podcasts'];

// Horizontal carousel row with arrow navigation + smooth sliding.
// `w` is the per-item width (px); children are laid out in a scroll track.
function Section({ title, sub, children, w = 184 }) {
  const trackRef = useRef(null);
  const scrollBy = (dir) => {
    const el = trackRef.current; if (!el) return;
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
          <span className="see-all" style={{ marginLeft: 8 }}>Show all</span>
        </div>
      </div>
      <div className="caro__track" ref={trackRef}>
        {Array.isArray(children)
          ? children.map((c, i) => <div className="caro__cell" style={{ width: w }} key={i}>{c}</div>)
          : <div className="caro__cell" style={{ width: w }}>{children}</div>}
      </div>
    </div>
  );
}

function ArtistCard({ artist }) {
  const { playQueue } = usePlayer();
  return (
    <Link className="card artist-card" to={`/artist/${artist.id}`}>
      <div className="card__art">
        <Cover seed={artist.seed} kind="artist" round={999} style={{ borderRadius: '50%' }} />
        <button className="play-btn card__play" onClick={(e) => { e.preventDefault(); playQueue(albums.find((a) => a.artistId === artist.id)?.trackIds || albums[0].trackIds, 0); }}>
          <Icon name="play" size={16} />
        </button>
      </div>
      <div className="card__title" style={{ textAlign: 'center' }}>{artist.name}</div>
      <div className="card__sub" style={{ textAlign: 'center' }}>Artist</div>
    </Link>
  );
}

// Spotify-style big feature card: header (thumb + title + type) over a full-bleed cover
function FeatureCard({ album, kind = 'Album' }) {
  const { playQueue } = usePlayer();
  return (
    <Link className="feat" to={`/album/${album.id}`}>
      <div className="feat__art"><Cover seed={album.seed} round={0} style={{ width: '100%', height: '100%' }} /></div>
      <div className="feat__scrim" />
      <div className="feat__head">
        <Cover seed={album.seed} round={6} style={{ width: 54, height: 54, flexShrink: 0 }} />
        <div className="feat__info">
          <div className="feat__title">{album.title}</div>
          <div className="feat__meta"><span>{kind}</span> · {artistName(album.artistId)}</div>
        </div>
      </div>
      <button className="play-btn feat__play" onClick={(e) => { e.preventDefault(); playQueue(album.trackIds, 0); }}><Icon name="play" size={18} /></button>
    </Link>
  );
}

export default function Home() {
  const nav = useNavigate();
  const { playQueue } = usePlayer();
  const { userPlaylists } = useStore();
  const [filter, setFilter] = useState('All');
  const [emptyPreview, setEmptyPreview] = useState(false);
  const heroBg = usePexelsImage('header', 'home-hero', 'large2x') || '/img/curves.jpg';

  const libraryEmpty = albums.length === 0 && playlists.length === 0 && userPlaylists.length === 0;
  if (emptyPreview || libraryEmpty) {
    return <HomeEmpty previewing={emptyPreview} onExit={() => setEmptyPreview(false)} />;
  }

  // quick-access tiles: Liked Songs + playlists + a couple albums (8 total)
  const tilePlaylists = [...userPlaylists, ...playlists];
  const quickTiles = [
    { id: 'liked', title: 'Liked Songs', to: '/favorites', liked: true },
    ...tilePlaylists.map((p) => ({ id: p.id, title: p.title, to: `/playlist/${p.id}`, seed: p.seed })),
    ...albums.map((a) => ({ id: a.id, title: a.title, to: `/album/${a.id}`, seed: a.seed })),
  ].slice(0, 8);

  return (
    <div>
      <div className="page" style={{ paddingTop: 18 }}>
        {/* featured hero — Cinematic Spotlight (variant C) */}
        <div className="spotlight">
          <div className="spotlight__bg" style={{ backgroundImage: `url(${heroBg})` }} />
          <div className="spotlight__veil" />
          <div className="spotlight__top">
            <button className="spotlight__fav" title="Save artist"><Icon name="heart" size={18} /></button>
          </div>
          <div className="spotlight__body">
            <div className="eyebrow" style={{ marginBottom: 12 }}>Artist of the week</div>
            <h1 className="display spotlight__title">{artists[0].name}</h1>
            <div className="spotlight__sub">{albums[0].title} · new EP out now</div>
            <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginTop: 20 }}>
              <button className="play-btn spotlight__play" onClick={() => playQueue(albums[0].trackIds, 0)}><Icon name="play" size={20} /></button>
              <Link className="btn btn--ghost" style={{ padding: '13px 24px' }} to={`/artist/${artists[0].id}`}>View artist</Link>
            </div>
          </div>
        </div>

        {/* filter chips */}
        <div style={{ display: 'flex', gap: 10, marginBottom: 22, alignItems: 'center' }}>
          {FILTERS.map((f) => <button key={f} className={'chip' + (filter === f ? ' chip--active' : '')} onClick={() => setFilter(f)}>{f}</button>)}
          <button className="chip" style={{ marginLeft: 'auto' }} onClick={() => setEmptyPreview(true)} title="Preview the empty-library state">
            <Icon name="compass" size={13} /> Preview empty state
          </button>
        </div>

        {/* quick-access tile grid (personal playlists / most played on top) */}
        {filter === 'Music' ? (
          <>
            <div className="section-head" style={{ marginTop: 4 }}>
              <div>
                <div className="mono" style={{ fontSize: 10.5, letterSpacing: '0.18em', color: 'var(--faint)', textTransform: 'uppercase', marginBottom: 4 }}>New music</div>
                <h2 className="section-title">Recently released</h2>
              </div>
              <span className="see-all">Show all</span>
            </div>
            <div className="feat-grid">
              {recentlyReleased().map((a, i) => <FeatureCard key={a.id} album={a} kind={i % 3 === 0 ? 'Single' : 'Album'} />)}
            </div>
          </>
        ) : (
        <div className="qtiles">
          {quickTiles.map((t) => (
            <Link key={t.id} to={t.to} className="qtile">
              {t.liked ? (
                <div className="qtile__art qtile__art--liked"><Icon name="heartFill" size={22} /></div>
              ) : (
                <Cover seed={t.seed} round={0} className="qtile__art" />
              )}
              <span className="qtile__title">{t.title}</span>
              <button className="play-btn qtile__play" onClick={(e) => { e.preventDefault(); nav(t.to); }}><Icon name="play" size={15} /></button>
            </Link>
          ))}
        </div>
        )}

        {/* Made for you */}
        <Section title="Luca Pinta" sub="Made for you" w={184}>
          {[...mostPlayed(), ...mostPlayed()].map((a, i) => <AlbumCard key={a.id + '-' + i} album={a} sub="Daily Mix" />)}
        </Section>

        {/* Recommended artists (round) */}
        <Section title="Recommended artists" sub="Based on your listening" w={160}>
          {[...artists, ...artists].map((a, i) => <ArtistCard key={a.id + '-' + i} artist={a} />)}
        </Section>

        {/* Most played */}
        <Section title="Most played" w={184}>
          {[...mostPlayed(), ...mostPlayed()].map((a, i) => <AlbumCard key={a.id + '-' + i} album={a} />)}
        </Section>

        {/* Explore from your library */}
        <Section title="Explore from your library" w={184}>
          {[...tilePlaylists.map((p) => (
            <Link key={p.id} className="card" to={`/playlist/${p.id}`}>
              <div className="card__art"><Cover seed={p.seed} kind="playlist" /></div>
              <div className="card__title">{p.title}</div>
              <div className="card__sub">{p.trackIds.length} tracks</div>
            </Link>
          )), ...albums.map((a) => <AlbumCard key={'x' + a.id} album={a} sub="Album" />)]}
        </Section>

        {/* Newly added */}
        <Section title="Newly added releases" w={184}>
          {[...newlyAdded(), ...newlyAdded()].map((a, i) => <AlbumCard key={a.id + '-' + i} album={a} sub={`${a.year}`} />)}
        </Section>

        {/* Recently released */}
        <Section title="Recently released" w={184}>
          {[...recentlyReleased(), ...recentlyReleased()].map((a, i) => <AlbumCard key={a.id + '-' + i} album={a} sub={`${a.year}`} />)}
        </Section>
      </div>
    </div>
  );
}
