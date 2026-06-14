import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Cover from './Cover.jsx';
import Icon from './Icon.jsx';
import { usePlayer } from '../player.jsx';
import { usePexels } from '../usePexels.js';
import { songById, artistName, albumTitle, fmtTime } from '../data.js';

const LS_W = 'sonoro_queue_w';
const WMIN = 300, WMAX = 560, DEFAULT = 360;
const clampW = (w) => Math.max(WMIN, Math.min(WMAX, w));

// Docked, edge-resizable queue panel (like the sidebar, on the right).
export default function QueueDrawer() {
  const {
    queue, index, current, isPlaying, progress,
    toggle, next, prev, playQueue, jumpTo,
    removeFromQueue, moveInQueue, clearQueue,
    isLiked, toggleLike, queueOpen, setQueueOpen,
  } = usePlayer();

  const [tab, setTab] = useState('next');
  const [width, setWidth] = useState(() => {
    try { return clampW(JSON.parse(localStorage.getItem(LS_W)) || DEFAULT); } catch { return DEFAULT; }
  });
  const [dragging, setDragging] = useState(false);
  const dragRow = useRef(null);
  const photo = usePexels('abstract texture art', current.title, { field: 'tiny' });
  const glow = photo?.avg || 'var(--acc)';

  useEffect(() => { localStorage.setItem(LS_W, JSON.stringify(width)); }, [width]);

  useEffect(() => {
    if (!dragging) return;
    const onMove = (e) => setWidth(clampW(window.innerWidth - e.clientX));
    const onUp = () => { setDragging(false); document.body.style.userSelect = ''; document.body.style.cursor = ''; };
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'col-resize';
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); };
  }, [dragging]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && setQueueOpen(false);
    if (queueOpen) window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [queueOpen, setQueueOpen]);

  if (!queueOpen) return null;

  const rows = queue.map((id, i) => ({ id, i, song: songById(id) })).filter((x) => x.song);
  const upNext = rows.filter((x) => x.i > index);
  const history = rows.filter((x) => x.i < index).reverse();
  const list = tab === 'next' ? upNext : history;
  const totalLeft = upNext.reduce((s, x) => s + x.song.dur, 0);
  const pct = Math.min(100, (progress / current.dur) * 100);
  const onDrop = (toIndex) => { if (dragRow.current != null) moveInQueue(dragRow.current, toIndex); dragRow.current = null; };

  return (
    <aside className={'qdock' + (dragging ? ' qdock--dragging' : '')} style={{ width }}>
      {/* left-edge resize handle */}
      <div className="qdock-resize" onPointerDown={(e) => { e.preventDefault(); setDragging(true); }} title="Drag to resize" role="separator" aria-orientation="vertical">
        <span className="qdock-resize__grip" />
      </div>

      {/* header */}
      <div className="qdock__head">
        <div className="qdock__titlewrap">
          <div className="qdock__title">Queue</div>
          <div className="qdock__count">{upNext.length} up next · {fmtTime(totalLeft)} left</div>
        </div>
        <button className="icon-btn" style={{ width: 32, height: 32 }} title="Clear up next" onClick={clearQueue}><Icon name="sparkle" size={16} /></button>
        <button className="icon-btn" style={{ width: 32, height: 32 }} title="Close" onClick={() => setQueueOpen(false)}><Icon name="x" size={17} /></button>
      </div>

      {/* now playing showcase */}
      <div className="qdock__np" style={{ '--glow': glow }}>
        <div className="qdock__npglow" />
        <Cover seed={current.title} round={12} style={{ width: 64, height: 64, flexShrink: 0, position: 'relative', zIndex: 1 }} />
        <div className="qdock__npmeta">
          <Link to={`/album/${current.albumId}`} className="qdock__nptitle">{current.title}</Link>
          <Link to={`/artist/${current.artistId}`} className="qdock__npsub">{artistName(current.artistId)}</Link>
          <div className="qdock__bararea">
            <div className="qdock__prog"><div className="qdock__progfill" style={{ width: pct + '%' }} /></div>
            <div className="qdock__time"><span>{fmtTime(progress)}</span><span>{fmtTime(current.dur)}</span></div>
          </div>
        </div>
        <div className="qdock__npctrl">
          <button className="icon-btn" onClick={prev} style={{ width: 30, height: 30 }}><Icon name="prev" size={16} /></button>
          <button className="play-btn" onClick={toggle} style={{ width: 38, height: 38 }}><Icon name={isPlaying ? 'pause' : 'play'} size={16} /></button>
          <button className="icon-btn" onClick={next} style={{ width: 30, height: 30 }}><Icon name="next" size={16} /></button>
        </div>
      </div>

      {/* tabs */}
      <div className="qdock__tabs">
        <button className={'qdock__tab' + (tab === 'next' ? ' qdock__tab--on' : '')} onClick={() => setTab('next')}>Up Next <span>{upNext.length}</span></button>
        <button className={'qdock__tab' + (tab === 'history' ? ' qdock__tab--on' : '')} onClick={() => setTab('history')}>History <span>{history.length}</span></button>
        <div style={{ flex: 1 }} />
        <button className="qdock__act" title="Shuffle up next" onClick={() => { const ids = [current.id, ...upNext.map((x) => x.song.id).sort(() => Math.random() - 0.5)]; playQueue(ids, 0); }}><Icon name="shuffle" size={15} /></button>
      </div>

      {/* list */}
      <div className="qdock__list">
        {list.length === 0 && <div className="qdock__empty">{tab === 'next' ? 'Nothing queued after this track.' : 'No history yet.'}</div>}
        {list.map(({ i, song }) => (
          <div key={i} className="qdock__row" draggable={tab === 'next'}
            onDragStart={() => { dragRow.current = i; }} onDragOver={(e) => e.preventDefault()} onDrop={() => onDrop(i)}>
            {tab === 'next' && <span className="qdock__rowgrip"><Icon name="grip" size={15} /></span>}
            <button className="qdock__rowart" onClick={() => jumpTo(i)} title="Play now">
              <Cover seed={song.title} round={7} style={{ width: 42, height: 42 }} />
              <span className="qdock__rowplay"><Icon name="play" size={14} /></span>
            </button>
            <button className="qdock__rowmeta" onClick={() => jumpTo(i)}>
              <span className="qdock__rowtitle">{song.title}</span>
              <span className="qdock__rowsub">{artistName(song.artistId)} · {albumTitle(song.albumId)}</span>
            </button>
            <span className="qdock__rowdur">{fmtTime(song.dur)}</span>
            <button className={'qdock__rowlike' + (isLiked(song.id) ? ' qdock__rowlike--on' : '')} onClick={() => toggleLike(song.id)}>
              <Icon name={isLiked(song.id) ? 'heartFill' : 'heart'} size={15} />
            </button>
            {tab === 'next' && <button className="qdock__rowx" onClick={() => removeFromQueue(i)}><Icon name="x" size={14} /></button>}
          </div>
        ))}
      </div>

      {/* footer */}
      <div className="qdock__foot">
        <span className="qdock__fromlabel">Playing from <strong>queue</strong></span>
        <button className="qdock__clear" onClick={clearQueue}>Clear up next</button>
      </div>
    </aside>
  );
}
