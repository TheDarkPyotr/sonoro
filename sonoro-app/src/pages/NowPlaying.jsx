import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Art from '../components/Art.jsx';
import Icon from '../components/Icon.jsx';
import Visualizer from '../components/Visualizer.jsx';
import AddToMenu from '../components/AddToMenu.jsx';
import { ArtistLink, AlbumLink } from '../components/EntityLink.jsx';
import { usePlayer } from '../player.jsx';
import { imageUrl, library } from '../api/library.js';
import { useAsync } from '../hooks/useAsync.js';

function fmtTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

// Stable per-track tonal palette (the reference derives this from the cover's average color via
// Pexels; the real app has no Pexels, so we seed a dark hex from the album/track id instead).
const TONES = ['#1f2a24', '#22263a', '#2a2030', '#1d2a2e', '#2e2a1c', '#241f2e', '#2a1f22', '#1c2a30'];
function toneFor(key = '') {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0;
  return TONES[Math.abs(h) % TONES.length];
}

function rgbToHex(r, g, b) {
  return `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("")}`;
}

function dominantColorFromImage(img) {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(img, 0, 0, size, size);
  const pixels = ctx.getImageData(0, 0, size, size).data;
  const buckets = new Map();

  for (let i = 0; i < pixels.length; i += 4) {
    const alpha = pixels[i + 3];
    if (alpha < 180) continue;

    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const saturation = max === 0 ? 0 : (max - min) / max;
    const lightness = (max + min) / 510;
    const score = 1 + saturation * 3 - Math.abs(lightness - 0.45);
    const key = `${r >> 4},${g >> 4},${b >> 4}`;
    const bucket = buckets.get(key) || { r: 0, g: 0, b: 0, count: 0, score: 0 };

    bucket.r += r;
    bucket.g += g;
    bucket.b += b;
    bucket.count += 1;
    bucket.score += score;
    buckets.set(key, bucket);
  }

  let best = null;
  for (const bucket of buckets.values()) {
    if (!best || bucket.score > best.score) best = bucket;
  }

  return best ? rgbToHex(best.r / best.count, best.g / best.count, best.b / best.count) : null;
}

function useCoverBackground(cover, fallback) {
  const [color, setColor] = useState(fallback);

  useEffect(() => {
    let cancelled = false;
    setColor((prev) => (prev === fallback ? prev : fallback));
    if (!cover || typeof Image === "undefined") return undefined;

    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      try {
        const next = dominantColorFromImage(img);
        if (!cancelled && next) setColor(next);
      } catch {
        if (!cancelled) setColor(fallback);
      }
    };
    img.onerror = () => {
      if (!cancelled) setColor(fallback);
    };
    img.src = cover;

    return () => { cancelled = true; };
  }, [cover, fallback]);

  return color;
}

// Full-screen now-playing (feature 005) — immersive reference layout: art / lyrics stage, a
// full-background visualizer, and a chip toolbar (Like / Lyrics / Visualizer / Add to). A pure
// reflection of the shared player state.
export default function NowPlaying() {
  const {
    current, isPlaying, positionSec, durationSec, volume,
    toggle, next, prev, seek, setVolume,
    shuffle, repeat, toggleShuffle, cycleRepeat,
    isFavorite, toggleFavorite, nowPlaying, closeFullscreen,
  } = usePlayer();

  const [view, setView] = useState('art');   // 'art' | 'lyrics'
  const [viz, setViz] = useState(false);
  const [vizPreset, setVizPreset] = useState('spectrum');
  const [exiting, setExiting] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  // Play the exit animation, then drop the overlay — the page underneath was never unmounted.
  const close = () => { setExiting(true); setTimeout(() => closeFullscreen(), 300); };

  // Esc closes the overlay (it's a modal surface now, not a route).
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Lyrics for the current track (hooks run before any early return).
  const { data: lyrics, loading: lyricsLoading } = useAsync(
    () => (current ? library.getLyrics(current.id) : Promise.resolve({ synced: false, lines: [] })),
    [current?.id],
  );

  // Server metadata (when it matches the current track) is the reliable source for the cover
  // and album link — queue items from some pages carry no art. Cover art lives on the album.
  const meta = nowPlaying && nowPlaying.id === current?.id ? nowPlaying : current;
  const albumId = meta?.albumId || current?.albumId;
  const albumName = meta?.albumName || current?.albumName;
  const artistId = meta?.artistId || current?.artistId;
  const fallbackBg = toneFor(albumId || current?.id || '');
  const cover = meta?.hasPrimaryImage ? imageUrl(albumId || meta.id, { maxWidth: 900 }) : null;
  const bg = useCoverBackground(cover, fallbackBg);

  if (!current) {
    return (
      <div className="imm2" style={{ background: '#15161b', color: '#fff', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
        <button className="imm2__btn" title="Back" aria-label="Back" onClick={close} style={{ position: 'absolute', top: 18, left: 18 }}><Icon name="minimize" size={20} /></button>
        <div>
          <h1 className="display" style={{ marginBottom: 10 }}>Nothing playing</h1>
          <p style={{ color: 'var(--muted)' }}>Pick a track to start listening.</p>
        </div>
      </div>
    );
  }

  const ink = '#ffffff';
  const soft = 'rgba(255,255,255,';
  const pct = durationSec > 0 ? Math.min(100, (positionSec / durationSec) * 100) : 0;
  const onScrub = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    seek(((e.clientX - r.left) / r.width) * durationSec);
  };
  const onVol = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    setVolume(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)));
  };

  const lines = lyrics?.lines || [];
  const posMs = positionSec * 1000;
  const activeLine = lyrics?.synced
    ? lines.reduce((best, l, i) => (l.startMs != null && l.startMs <= posMs ? i : best), -1)
    : -1;

  return (
    <div className={'imm2' + (exiting ? ' imm2--exit' : '')} style={{ background: bg, color: ink }}>
      <div className="imm2__shade" style={{ background: `linear-gradient(180deg, ${soft}0.16), transparent 30%, transparent 72%, ${soft}0.14))` }} />

      {viz && <div className="imm2__viz"><Visualizer color={bg} playing={isPlaying} preset={vizPreset} /></div>}

      <div className="imm2__top">
        <button className="imm2__btn" title="Exit full screen" aria-label="Exit full screen" onClick={close} style={{ color: ink }}><Icon name="minimize" size={20} /></button>
        <div className="imm2__eyebrow" style={{ opacity: 0.8 }}>Now Playing</div>
        <button className="imm2__btn" title="Add to playlist" aria-label="Add to playlist" onClick={() => setAddOpen(true)} style={{ color: ink }}><Icon name="plus" size={20} /></button>
      </div>

      <div className="imm2__stage">
        {view === 'art' ? (
          viz ? null : (
            <div className="imm2__art" key={current.id}>
              <Art src={cover} alt={albumName || current.name} round={18} style={{ width: 300, height: 300 }} />
              <button className="imm2__cover-play" onClick={toggle} aria-label={isPlaying ? 'Pause' : 'Play'} style={{ color: ink, borderColor: `${soft}0.35)` }}>
                <Icon name={isPlaying ? 'pause' : 'play'} size={30} />
              </button>
            </div>
          )
        ) : (
          <div className="imm2__lyrics">
            {lyricsLoading ? (
              <div style={{ color: `${soft}0.6)` }}>Loading lyrics…</div>
            ) : lines.length === 0 ? (
              <div style={{ color: `${soft}0.6)` }}>No lyrics available for this track.</div>
            ) : (
              lines.map((line, i) => (
                line.text === '' ? <div key={i} style={{ height: 8 }} /> : (
                  <div
                    key={i}
                    onClick={() => line.startMs != null && seek(line.startMs / 1000)}
                    className={'imm2__lyric' + (i === activeLine ? ' imm2__lyric--on' : i < activeLine && activeLine >= 0 ? ' imm2__lyric--past' : '')}
                    style={i === activeLine ? { color: ink } : { color: `${soft}${i < activeLine && activeLine >= 0 ? '0.4' : '0.55'})` }}
                  >
                    {line.text}
                  </div>
                )
              ))
            )}
          </div>
        )}

        <div className="imm2__meta" key={current.id + '-meta'}>
          {albumId
            ? <Link to={`/album/${albumId}`} onClick={closeFullscreen} className="imm2__title" style={{ color: ink }}>{current.name}</Link>
            : <span className="imm2__title" style={{ color: ink }}>{current.name}</span>}
          <div className="imm2__sub" style={{ color: `${soft}0.75)` }}>
            <ArtistLink id={artistId} name={current.artistName} fallback="Unknown artist" className="link-sub" onClick={closeFullscreen} />
            {albumName ? <> — <AlbumLink id={albumId} name={albumName} className="link-sub" onClick={closeFullscreen} /></> : null}
          </div>
        </div>
      </div>

      <div className="imm2__bottom">
        <div className="imm2__scrub">
          <span className="mono" style={{ opacity: 0.7 }}>{fmtTime(positionSec)}</span>
          <div className="imm2__prog" onClick={onScrub} role="slider" aria-label="Seek"
            aria-valuemin={0} aria-valuemax={Math.round(durationSec)} aria-valuenow={Math.round(positionSec)} tabIndex={0}
            style={{ background: `${soft}0.22)` }}>
            <div className="imm2__progfill" style={{ width: pct + '%', background: ink }} />
            <div className="imm2__progdot" style={{ left: pct + '%', background: ink }} />
          </div>
          <span className="mono" style={{ opacity: 0.7 }}>-{fmtTime(Math.max(0, durationSec - positionSec))}</span>
        </div>

        <div className="imm2__transport">
          <button className="imm2__btn" onClick={toggleShuffle} aria-pressed={shuffle} aria-label="Shuffle" style={{ color: ink, opacity: shuffle ? 1 : 0.6 }}><Icon name="shuffle" size={20} /></button>
          <button className="imm2__btn" onClick={prev} aria-label="Previous" style={{ color: ink }}><Icon name="prev" size={26} /></button>
          <button className="imm2__bigplay" onClick={toggle} aria-label={isPlaying ? 'Pause' : 'Play'} style={{ background: ink, color: bg }}><Icon name={isPlaying ? 'pause' : 'play'} size={24} /></button>
          <button className="imm2__btn" onClick={next} aria-label="Next" style={{ color: ink }}><Icon name="next" size={26} /></button>
          <button className="imm2__btn" onClick={cycleRepeat} aria-label={repeat === 'one' ? 'Repeat one' : repeat === 'all' ? 'Repeat all' : 'Repeat off'} style={{ color: ink, opacity: repeat !== 'off' ? 1 : 0.6, position: 'relative' }}>
            <Icon name="repeat" size={20} />
            {repeat === 'one' && <span aria-hidden="true" style={{ position: 'absolute', right: -2, bottom: -2, fontSize: 9, fontWeight: 800 }}>1</span>}
          </button>
        </div>

        <div className="imm2__tools">
          <button className="imm2__chip" onClick={toggleFavorite} aria-pressed={isFavorite} aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'} style={{ borderColor: `${soft}0.28)`, color: ink, background: isFavorite ? `${soft}0.16)` : 'transparent' }}>
            <Icon name={isFavorite ? 'heartFill' : 'heart'} size={16} /> {isFavorite ? 'Liked' : 'Like'}
          </button>
          <button className={'imm2__chip' + (view === 'lyrics' ? ' imm2__chip--on' : '')} onClick={() => setView((v) => (v === 'lyrics' ? 'art' : 'lyrics'))} aria-pressed={view === 'lyrics'}
            style={{ borderColor: `${soft}0.28)`, color: ink, background: view === 'lyrics' ? `${soft}0.16)` : 'transparent' }}>
            <Icon name="list" size={16} /> Lyrics
          </button>
          <button className={'imm2__chip' + (viz ? ' imm2__chip--on' : '')} onClick={() => setViz((v) => !v)} aria-pressed={viz}
            style={{ borderColor: `${soft}0.28)`, color: ink, background: viz ? `${soft}0.16)` : 'transparent' }}>
            <Icon name="radio" size={16} /> Visualizer
          </button>
          {viz && (
            <button className="imm2__chip" onClick={() => setVizPreset((p) => (p === 'spectrum' ? 'nebula' : 'spectrum'))} style={{ borderColor: `${soft}0.28)`, color: ink }}>
              <Icon name="sparkle" size={16} /> {vizPreset === 'spectrum' ? 'Spectrum' : 'Nebula'}
            </button>
          )}
          <button className="imm2__chip" onClick={() => setAddOpen(true)} style={{ borderColor: `${soft}0.28)`, color: ink }}>
            <Icon name="plus" size={16} /> Add to
          </button>
        </div>
      </div>

      {addOpen && (
        <>
          <div onClick={() => setAddOpen(false)} aria-hidden="true" style={{ position: 'fixed', inset: 0, zIndex: 60 }} />
          <div style={{ position: 'fixed', bottom: 132, left: '50%', transform: 'translateX(-50%)', zIndex: 61 }}>
            <AddToMenu trackId={current.id} onClose={() => setAddOpen(false)} />
          </div>
        </>
      )}

      {/* volume — kept available on the full-screen view (FR-010) */}
      <div className="imm2__scrub" style={{ position: 'absolute', bottom: 18, right: 24, maxWidth: 180, zIndex: 5 }}>
        <button className="imm2__btn" aria-label={volume === 0 ? 'Unmute' : 'Mute'} onClick={() => setVolume(volume === 0 ? 0.8 : 0)} style={{ width: 30, height: 30, color: ink }}>
          <Icon name="volume" size={16} />
        </button>
        <div className="imm2__prog" onClick={onVol} role="slider" aria-label="Volume" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(volume * 100)} tabIndex={0} style={{ background: `${soft}0.22)` }}>
          <div className="imm2__progfill" style={{ width: volume * 100 + '%', background: ink }} />
        </div>
      </div>
    </div>
  );
}
