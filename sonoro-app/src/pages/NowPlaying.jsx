import { useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import Cover from '../components/Cover.jsx';
import Icon from '../components/Icon.jsx';
import Visualizer from '../components/Visualizer.jsx';
import { usePlayer } from '../player.jsx';
import { useStore } from '../store.jsx';
import { usePexels } from '../usePexels.js';
import { artistName, albumTitle, getLyrics, fmtTime, playlists as libPlaylists } from '../data.js';

// luminance of a #rrggbb hex → choose readable text color
function readable(hex) {
  if (!hex || hex[0] !== '#' || hex.length < 7) return '#ffffff';
  const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.6 ? '#15161b' : '#ffffff';
}

// VARIANT B — immersive, solid color background taken from the cover
export default function NowPlaying() {
  const nav = useNavigate();
  const { current, isPlaying, progress, shuffle, repeat,
    toggle, next, prev, seek, setShuffle, setRepeat, isLiked, toggleLike } = usePlayer();
  const { userPlaylists, folders, extraTracks, addTrackToPlaylist, createPlaylistWithTrack } = useStore();

  const [view, setView] = useState('art');   // 'art' | 'lyrics'
  const [viz, setViz] = useState(false);
  const [vizPreset, setVizPreset] = useState('spectrum');
  const [exiting, setExiting] = useState(false);
  const close = () => { setExiting(true); setTimeout(() => nav(-1), 300); };
  const [addOpen, setAddOpen] = useState(false);
  const [toast, setToast] = useState('');
  const addRef = useRef(null);

  const photo = usePexels('abstract texture art', current.title, { field: 'tiny' });
  const bg = photo?.avg || '#222831';
  const ink = readable(bg);
  const soft = ink === '#ffffff' ? 'rgba(255,255,255,' : 'rgba(20,22,27,';

  const pct = Math.min(100, (progress / current.dur) * 100);
  const lyrics = getLyrics(current);
  let activeLine = 0;
  for (let i = 0; i < lyrics.length; i++) if (progress >= lyrics[i].time) activeLine = i;

  const onScrub = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    seek(((e.clientX - r.left) / r.width) * current.dur);
  };

  useEffect(() => {
    if (!addOpen) return;
    const onClick = (e) => { if (addRef.current && !addRef.current.contains(e.target)) setAddOpen(false); };
    window.addEventListener('mousedown', onClick);
    return () => window.removeEventListener('mousedown', onClick);
  }, [addOpen]);

  const flash = (msg) => { setToast(msg); setTimeout(() => setToast(''), 1900); };
  const allPlaylists = [...userPlaylists, ...libPlaylists];
  const inPlaylist = (p) => (p.trackIds || []).includes(current.id) || (extraTracks[p.id] || []).includes(current.id);

  const addTo = (p) => { addTrackToPlaylist(p.id, current.id); flash(`Added to ${p.title || p.name}`); setAddOpen(false); };
  const addNew = () => { createPlaylistWithTrack(current.id, null, current.title); flash('New playlist created'); setAddOpen(false); };
  const addToFolder = (f) => { createPlaylistWithTrack(current.id, f.id, current.title); flash(`Added to ${f.name}`); setAddOpen(false); };

  return (
    <div className={'imm2' + (exiting ? ' imm2--exit' : '')} style={{ background: bg, color: ink }}>
      {/* tonal depth over the solid color (kept subtle — mostly flat) */}
      <div className="imm2__shade" style={{ background: `linear-gradient(180deg, ${soft}0.16), transparent 30%, transparent 72%, ${soft}0.14))` }} />

      {/* visualizer layer (cover-toned) */}
      {viz && <div className="imm2__viz"><Visualizer color={bg} playing={isPlaying} preset={vizPreset} /></div>}

      {/* top bar (no search) */}
      <div className="imm2__top">
        <button className="imm2__btn" title="Exit full screen" onClick={close} style={{ color: ink }}><Icon name="minimize" size={20} /></button>
        <div className="imm2__eyebrow" style={{ opacity: 0.8 }}>Now Playing</div>
        <div className="imm2__add" ref={addRef}>
          <button className="imm2__btn" title="Add to playlist" onClick={() => setAddOpen((v) => !v)} style={{ color: ink }}><Icon name="plus" size={20} /></button>
          {addOpen && (
            <div className="addpl" style={{ color: 'var(--text)' }}>
              <div className="addpl__head">Add “{current.title}” to…</div>
              <button className="addpl__new" onClick={addNew}><span className="addpl__newico"><Icon name="plus" size={16} /></span>New playlist</button>
              <div className="addpl__scroll">
                {allPlaylists.map((p) => (
                  <button key={p.id} className="addpl__item" onClick={() => addTo(p)}>
                    <Cover seed={p.seed} kind="playlist" round={6} style={{ width: 34, height: 34 }} />
                    <span className="addpl__name">{p.title || p.name}</span>
                    {inPlaylist(p) ? <Icon name="check" size={16} style={{ color: 'var(--acc)' }} /> : <Icon name="plus" size={15} style={{ color: 'var(--faint)' }} />}
                  </button>
                ))}
                {folders.length > 0 && <div className="addpl__label">Folders</div>}
                {folders.map((f) => (
                  <button key={f.id} className="addpl__item" onClick={() => addToFolder(f)}>
                    <span className="addpl__folder"><Icon name="folder" size={17} /></span>
                    <span className="addpl__name">{f.name}</span>
                    <Icon name="plus" size={15} style={{ color: 'var(--faint)' }} />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* center stage */}
      <div className="imm2__stage">
        {view === 'art' ? (
          viz ? null : (
          <div className="imm2__art" key={current.id}>
            <Cover seed={current.title} round={18} style={{ width: 300, height: 300 }} />
            <button className="imm2__cover-play" onClick={toggle} style={{ color: ink, borderColor: `${soft}0.35)` }}>
              <Icon name={isPlaying ? 'pause' : 'play'} size={30} />
            </button>
          </div>
          )
        ) : (
          <div className="imm2__lyrics">
            {lyrics.map((line, i) => (
              line.text === '' ? <div key={i} style={{ height: 8 }} /> : (
                <div key={i} onClick={() => seek(line.time)}
                  className={'imm2__lyric' + (i === activeLine ? ' imm2__lyric--on' : i < activeLine ? ' imm2__lyric--past' : '')}
                  style={i === activeLine ? { color: ink } : { color: `${soft}${i < activeLine ? '0.4' : '0.55'})` }}>
                  {line.text}
                </div>
              )
            ))}
          </div>
        )}

        <div className="imm2__meta" key={current.id + '-meta'}>
          <Link to={`/album/${current.albumId}`} className="imm2__title" style={{ color: ink }}>{current.title}</Link>
          <div className="imm2__sub" style={{ color: `${soft}0.75)` }}>
            <Link to={`/artist/${current.artistId}`} style={{ color: 'inherit' }}>{artistName(current.artistId)}</Link> — {albumTitle(current.albumId)}
          </div>
        </div>
      </div>

      {/* bottom controls */}
      <div className="imm2__bottom">
        <div className="imm2__scrub">
          <span className="mono" style={{ opacity: 0.7 }}>{fmtTime(progress)}</span>
          <div className="imm2__prog" onClick={onScrub} style={{ background: `${soft}0.22)` }}>
            <div className="imm2__progfill" style={{ width: pct + '%', background: ink }} />
            <div className="imm2__progdot" style={{ left: pct + '%', background: ink }} />
          </div>
          <span className="mono" style={{ opacity: 0.7 }}>-{fmtTime(current.dur - progress)}</span>
        </div>

        <div className="imm2__transport">
          <button className="imm2__btn" onClick={() => setShuffle(!shuffle)} style={{ color: ink, opacity: shuffle ? 1 : 0.6 }}><Icon name="shuffle" size={20} /></button>
          <button className="imm2__btn" onClick={prev} style={{ color: ink }}><Icon name="prev" size={26} /></button>
          <button className="imm2__bigplay" onClick={toggle} style={{ background: ink, color: bg }}><Icon name={isPlaying ? 'pause' : 'play'} size={24} /></button>
          <button className="imm2__btn" onClick={next} style={{ color: ink }}><Icon name="next" size={26} /></button>
          <button className="imm2__btn" onClick={() => setRepeat(!repeat)} style={{ color: ink, opacity: repeat ? 1 : 0.6 }}><Icon name="repeat" size={20} /></button>
        </div>

        <div className="imm2__tools">
          <button className="imm2__chip" onClick={() => toggleLike(current.id)} style={{ borderColor: `${soft}0.28)`, color: ink, background: isLiked(current.id) ? `${soft}0.16)` : 'transparent' }}>
            <Icon name={isLiked(current.id) ? 'heartFill' : 'heart'} size={16} /> {isLiked(current.id) ? 'Liked' : 'Like'}
          </button>
          <button className={'imm2__chip' + (view === 'lyrics' ? ' imm2__chip--on' : '')} onClick={() => setView((v) => (v === 'lyrics' ? 'art' : 'lyrics'))}
            style={{ borderColor: `${soft}0.28)`, color: ink, background: view === 'lyrics' ? `${soft}0.16)` : 'transparent' }}>
            <Icon name="list" size={16} /> Lyrics
          </button>
          <button className={'imm2__chip' + (viz ? ' imm2__chip--on' : '')} onClick={() => setViz((v) => !v)}
            style={{ borderColor: `${soft}0.28)`, color: ink, background: viz ? `${soft}0.16)` : 'transparent' }}>
            <Icon name="radio" size={16} /> Visualizer
          </button>
          {viz && (
            <button className="imm2__chip" onClick={() => setVizPreset((p) => (p === 'spectrum' ? 'nebula' : 'spectrum'))}
              style={{ borderColor: `${soft}0.28)`, color: ink }}>
              <Icon name="sparkle" size={16} /> {vizPreset === 'spectrum' ? 'Spectrum' : 'Nebula'}
            </button>
          )}
          <button className="imm2__chip" onClick={() => setAddOpen(true)} style={{ borderColor: `${soft}0.28)`, color: ink }}>
            <Icon name="plus" size={16} /> Add to
          </button>
        </div>
      </div>

      {toast && <div className="imm2__toast">{toast}</div>}
    </div>
  );
}
