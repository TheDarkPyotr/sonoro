import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Art from './Art.jsx';
import Icon from './Icon.jsx';
import { TrackSubLine } from './EntityLink.jsx';
import { usePlayer } from '../player.jsx';
import { imageUrl } from '../api/library.js';

const LS_W = 'sonoro_queue_w';
const WMIN = 300, WMAX = 560, DEFAULT = 360;
const clampW = (w) => Math.max(WMIN, Math.min(WMAX, w));

function fmtTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
const msToSec = (ms) => (ms ? ms / 1000 : 0);

// Docked, edge-resizable queue panel reading the shared player state (feature 003).
export default function QueueDrawer() {
  const {
    queue, index, current, isPlaying, positionSec, durationSec,
    toggle, next, prev, jumpTo, removeFromQueue, moveInQueue, clearQueue,
    queueOpen, setQueueOpen,
  } = usePlayer();

  const [tab, setTab] = useState('next');
  const [width, setWidth] = useState(() => {
    try { return clampW(JSON.parse(localStorage.getItem(LS_W)) || DEFAULT); } catch { return DEFAULT; }
  });
  const [dragging, setDragging] = useState(false);
  const dragRow = useRef(null);

  useEffect(() => { localStorage.setItem(LS_W, JSON.stringify(width)); }, [width]);

  useEffect(() => {
    if (!dragging) return undefined;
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

  const rows = queue.map((item, i) => ({ item, i }));
  const upNext = rows.filter((x) => x.i > index);
  const history = rows.filter((x) => x.i < index).reverse();
  const list = tab === 'next' ? upNext : history;
  const totalLeft = upNext.reduce((s, x) => s + msToSec(x.item.durationMs), 0);
  const pct = durationSec > 0 ? Math.min(100, (positionSec / durationSec) * 100) : 0;
  const onDrop = (toIndex) => { if (dragRow.current != null) moveInQueue(dragRow.current, toIndex); dragRow.current = null; };

  const artFor = (item, size) => (
    <Art src={item.hasAlbumImage && item.albumId ? imageUrl(item.albumId, { maxWidth: 160 }) : null} alt={item.albumName || item.name} round={7} style={{ width: size, height: size }} />
  );

  return (
    <aside className={'qdock' + (dragging ? ' qdock--dragging' : '')} style={{ width }}>
      <div className="qdock-resize" onPointerDown={(e) => { e.preventDefault(); setDragging(true); }} title="Drag to resize" role="separator" aria-orientation="vertical">
        <span className="qdock-resize__grip" />
      </div>

      <div className="qdock__head">
        <div className="qdock__titlewrap">
          <div className="qdock__title">Queue</div>
          <div className="qdock__count">{upNext.length} up next · {fmtTime(totalLeft)} left</div>
        </div>
        <button className="icon-btn" style={{ width: 32, height: 32 }} title="Clear up next" aria-label="Clear up next" onClick={clearQueue}><Icon name="sparkle" size={16} /></button>
        <button className="icon-btn" style={{ width: 32, height: 32 }} title="Close" aria-label="Close queue" onClick={() => setQueueOpen(false)}><Icon name="x" size={17} /></button>
      </div>

      {current && (
        <div className="qdock__np">
          <div style={{ position: 'relative', zIndex: 1 }}>{artFor(current, 64)}</div>
          <div className="qdock__npmeta">
            {current.albumId
              ? <Link to={`/album/${current.albumId}`} className="qdock__nptitle">{current.name}</Link>
              : <span className="qdock__nptitle">{current.name}</span>}
            <TrackSubLine
              artistId={current.artistId} artistName={current.artistName}
              albumId={current.albumId} albumName={current.albumName}
              className="qdock__npsub"
            />
            <div className="qdock__bararea">
              <div className="qdock__prog"><div className="qdock__progfill" style={{ width: pct + '%' }} /></div>
              <div className="qdock__time"><span>{fmtTime(positionSec)}</span><span>{fmtTime(durationSec)}</span></div>
            </div>
          </div>
          <div className="qdock__npctrl">
            <button className="icon-btn" onClick={prev} aria-label="Previous" style={{ width: 30, height: 30 }}><Icon name="prev" size={16} /></button>
            <button className="play-btn" onClick={toggle} aria-label={isPlaying ? 'Pause' : 'Play'} style={{ width: 38, height: 38 }}><Icon name={isPlaying ? 'pause' : 'play'} size={16} /></button>
            <button className="icon-btn" onClick={next} aria-label="Next" style={{ width: 30, height: 30 }}><Icon name="next" size={16} /></button>
          </div>
        </div>
      )}

      <div className="qdock__tabs">
        <button className={'qdock__tab' + (tab === 'next' ? ' qdock__tab--on' : '')} onClick={() => setTab('next')}>Up Next <span>{upNext.length}</span></button>
        <button className={'qdock__tab' + (tab === 'history' ? ' qdock__tab--on' : '')} onClick={() => setTab('history')}>History <span>{history.length}</span></button>
      </div>

      <div className="qdock__list">
        {list.length === 0 && <div className="qdock__empty">{tab === 'next' ? 'Nothing queued after this track.' : 'No history yet.'}</div>}
        {list.map(({ item, i }) => (
          <div key={i} className="qdock__row" draggable={tab === 'next'}
            onDragStart={() => { dragRow.current = i; }} onDragOver={(e) => e.preventDefault()} onDrop={() => onDrop(i)}>
            {tab === 'next' && <span className="qdock__rowgrip"><Icon name="grip" size={15} /></span>}
            <button className="qdock__rowart" onClick={() => jumpTo(i)} title="Play now" aria-label={`Play ${item.name}`}>
              {artFor(item, 42)}
              <span className="qdock__rowplay"><Icon name="play" size={14} /></span>
            </button>
            <div className="qdock__rowmeta">
              <button className="qdock__rowtitle" onClick={() => jumpTo(i)} title="Play now">{item.name}</button>
              <TrackSubLine
                artistId={item.artistId} artistName={item.artistName}
                albumId={item.albumId} albumName={item.albumName}
                className="qdock__rowsub"
              />
            </div>
            <span className="qdock__rowdur">{fmtTime(msToSec(item.durationMs))}</span>
            {tab === 'next' && <button className="qdock__rowx" onClick={() => removeFromQueue(i)} aria-label={`Remove ${item.name}`}><Icon name="x" size={14} /></button>}
          </div>
        ))}
      </div>

      <div className="qdock__foot">
        <span className="qdock__fromlabel">Playing from <strong>queue</strong></span>
        <button className="qdock__clear" onClick={clearQueue}>Clear up next</button>
      </div>
    </aside>
  );
}
