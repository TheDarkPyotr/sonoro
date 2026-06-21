import { useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';
import Art from './Art.jsx';
import AddToMenu from './AddToMenu.jsx';
import { ArtistLink } from './EntityLink.jsx';
import { usePlayer } from '../player.jsx';
import { imageUrl } from '../api/library.js';

function fmtTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

// Persistent player bar — reads the shared player state (single source of truth) and
// drives real audio via the engine (feature 003). Browse-only controls (like) are deferred.
export default function PlayerBar() {
  const {
    current, isPlaying, positionSec, durationSec, volume,
    toggle, next, prev, seek, setVolume, toggleQueue, queueOpen,
    shuffle, repeat, toggleShuffle, cycleRepeat,
    isFavorite, toggleFavorite, nowPlaying, openFullscreen,
  } = usePlayer();

  const [addOpen, setAddOpen] = useState(false);
  const repeatLabel = repeat === 'one' ? 'Repeat one' : repeat === 'all' ? 'Repeat all' : 'Repeat off';

  if (!current) {
    return (
      <div className="playerbar">
        <div className="pb-track">
          <div style={{ color: 'var(--muted)', fontSize: 13 }}>Nothing playing — pick a track to start.</div>
        </div>
      </div>
    );
  }

  // Server metadata (when it matches the current track) is the reliable source for cover +
  // album link; queue items from some pages carry no art. Cover art lives on the album.
  const meta = nowPlaying && nowPlaying.id === current.id ? nowPlaying : current;
  const albumId = meta.albumId || current.albumId;
  const cover = meta.hasPrimaryImage ? imageUrl(albumId || meta.id, { maxWidth: 160 }) : null;
  const pct = durationSec > 0 ? Math.min(100, (positionSec / durationSec) * 100) : 0;
  // Soft fade across the bar (matches the reference look; tint omitted — no Pexels in the app).
  const barStyle = { background: 'linear-gradient(90deg, transparent -12%, var(--bar-fade-a) 30%, var(--bar-fade-b) 100%)' };

  const onScrub = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    seek(((e.clientX - r.left) / r.width) * durationSec);
  };
  const onVol = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    setVolume(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)));
  };

  return (
    <div className="playerbar" style={barStyle}>
      <div className="pb-track">
        {albumId ? (
          <Link to={`/album/${albumId}`} title="Open album" style={{ flexShrink: 0 }}>
            <Art src={cover} alt={current.name} style={{ width: 56, height: 56 }} />
          </Link>
        ) : (
          <Art src={cover} alt={current.name} style={{ width: 56, height: 56 }} />
        )}
        <div style={{ minWidth: 0 }}>
          {albumId ? (
            <Link to={`/album/${albumId}`} className="pb-link pb-track__title" title="Open album">{current.name}</Link>
          ) : (
            <span className="pb-track__title">{current.name}</span>
          )}
          <ArtistLink
            id={meta.artistId || current.artistId}
            name={current.artistName}
            fallback="Unknown artist"
            className="pb-link pb-track__sub"
          />
        </div>
        <button
          className={'icon-btn' + (isFavorite ? ' icon-btn--active' : '')}
          onClick={toggleFavorite} aria-pressed={isFavorite}
          aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
          style={{ width: 28, height: 28 }}
        >
          <Icon name={isFavorite ? 'heartFill' : 'heart'} size={16} />
        </button>
      </div>

      <div className="pb-center">
        <div className="pb-controls">
          <button className={'icon-btn' + (shuffle ? ' icon-btn--active' : '')} onClick={toggleShuffle} aria-label="Shuffle" aria-pressed={shuffle} title="Shuffle">
            <Icon name="shuffle" size={17} />
          </button>
          <button className="icon-btn" onClick={prev} aria-label="Previous track"><Icon name="prev" size={19} /></button>
          <button className="play-btn" style={{ width: 40, height: 40 }} onClick={toggle} aria-label={isPlaying ? 'Pause' : 'Play'}>
            <Icon name={isPlaying ? 'pause' : 'play'} size={18} />
          </button>
          <button className="icon-btn" onClick={next} aria-label="Next track"><Icon name="next" size={19} /></button>
          <button
            className={'icon-btn' + (repeat !== 'off' ? ' icon-btn--active' : '')}
            onClick={cycleRepeat} aria-label={repeatLabel} title={repeatLabel}
            style={{ position: 'relative' }}
          >
            <Icon name="repeat" size={17} />
            {repeat === 'one' && (
              <span aria-hidden="true" style={{ position: 'absolute', right: 1, bottom: 1, fontSize: 8, fontWeight: 800, lineHeight: 1 }}>1</span>
            )}
          </button>
        </div>
        <div className="pb-scrub">
          <span className="mono">{fmtTime(positionSec)}</span>
          <div
            className="progress"
            onClick={onScrub}
            role="slider"
            aria-label="Seek"
            aria-valuemin={0}
            aria-valuemax={Math.round(durationSec)}
            aria-valuenow={Math.round(positionSec)}
            tabIndex={0}
          >
            <div className="progress__fill" style={{ width: pct + '%' }} />
            <div className="progress__thumb" style={{ left: pct + '%' }} />
          </div>
          <span className="mono">{fmtTime(durationSec)}</span>
        </div>
      </div>

      <div className="pb-extra">
        <div style={{ position: 'relative' }}>
          <button
            className={'icon-btn' + (addOpen ? ' icon-btn--active' : '')} onClick={() => setAddOpen((o) => !o)}
            aria-label="Add to playlist" aria-haspopup="menu" aria-expanded={addOpen} title="Add to playlist"
          >
            <Icon name="plus" size={17} />
          </button>
          {addOpen && (
            <>
              <div onClick={() => setAddOpen(false)} aria-hidden="true" style={{ position: 'fixed', inset: 0, zIndex: 40 }} />
              <div style={{ position: 'absolute', bottom: '130%', right: 0, zIndex: 50 }}>
                <AddToMenu trackId={current.id} onClose={() => setAddOpen(false)} />
              </div>
            </>
          )}
        </div>
        <button className="icon-btn" title="Full screen" aria-label="Full screen player" onClick={openFullscreen}><Icon name="maximize" size={17} /></button>
        <button className={'icon-btn' + (queueOpen ? ' icon-btn--active' : '')} title="Queue" aria-label="Toggle queue" onClick={toggleQueue}><Icon name="queue" size={18} /></button>
        <button className="icon-btn" aria-label={volume === 0 ? 'Unmute' : 'Mute'} onClick={() => setVolume(volume === 0 ? 0.8 : 0)} style={{ width: 28, height: 28 }}>
          <Icon name="volume" size={17} />
        </button>
        <div
          className="vol"
          onClick={onVol}
          role="slider"
          aria-label="Volume"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(volume * 100)}
          tabIndex={0}
        >
          <div className="vol__fill" style={{ width: volume * 100 + '%' }} />
        </div>
      </div>
    </div>
  );
}
