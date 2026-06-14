import { useNavigate, Link } from 'react-router-dom';
import Icon from './Icon.jsx';
import Cover from './Cover.jsx';
import { usePlayer } from '../player.jsx';
import { usePexels } from '../usePexels.js';
import { artistName, fmtTime } from '../data.js';

export default function PlayerBar() {
  const nav = useNavigate();
  const { current, isPlaying, progress, volume, shuffle, repeat,
    toggle, next, prev, seek, setVolume, setShuffle, setRepeat, isLiked, toggleLike, toggleQueue, queueOpen } = usePlayer();

  const pct = Math.min(100, (progress / current.dur) * 100);

  // tint the bar with the current track's artwork color (matches its Cover photo)
  const photo = usePexels('abstract texture art', current.title, { field: 'tiny' });
  const tint = photo?.avg ? photo.avg + '55' : 'transparent'; // soft alpha so text stays readable
  const barStyle = {
    background: `linear-gradient(90deg, ${tint} -12%, var(--bar-fade-a) 30%, var(--bar-fade-b) 100%)`,
  };

  const onScrub = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    seek(((e.clientX - r.left) / r.width) * current.dur);
  };
  const onVol = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    setVolume(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)));
  };

  return (
    <div className="playerbar" style={barStyle}>
      <div className="pb-track">
        {/* cover → album */}
        <Link to={`/album/${current.albumId}`} title="Open album" style={{ flexShrink: 0 }}>
          <Cover seed={current.title} />
        </Link>
        <div style={{ minWidth: 0 }}>
          {/* song title → album */}
          <Link to={`/album/${current.albumId}`} className="pb-link pb-track__title" title="Open album">{current.title}</Link>
          {/* artist → artist page */}
          <Link to={`/artist/${current.artistId}`} className="pb-link pb-track__sub" title="Open artist">{artistName(current.artistId)}</Link>
        </div>
        <button
          className={'icon-btn' + (isLiked(current.id) ? ' icon-btn--active' : '')}
          onClick={() => toggleLike(current.id)}
          style={{ width: 28, height: 28 }}
        >
          <Icon name={isLiked(current.id) ? 'heartFill' : 'heart'} size={16} />
        </button>
      </div>

      <div className="pb-center">
        <div className="pb-controls">
          <button className={'icon-btn' + (shuffle ? ' icon-btn--active' : '')} onClick={() => setShuffle(!shuffle)}><Icon name="shuffle" size={17} /></button>
          <button className="icon-btn" onClick={prev}><Icon name="prev" size={19} /></button>
          <button className="play-btn" style={{ width: 40, height: 40 }} onClick={toggle}>
            <Icon name={isPlaying ? 'pause' : 'play'} size={18} />
          </button>
          <button className="icon-btn" onClick={next}><Icon name="next" size={19} /></button>
          <button className={'icon-btn' + (repeat ? ' icon-btn--active' : '')} onClick={() => setRepeat(!repeat)}><Icon name="repeat" size={17} /></button>
        </div>
        <div className="pb-scrub">
          <span className="mono">{fmtTime(progress)}</span>
          <div className="progress" onClick={onScrub}>
            <div className="progress__fill" style={{ width: pct + '%' }} />
            <div className="progress__thumb" style={{ left: pct + '%' }} />
          </div>
          <span className="mono">{fmtTime(current.dur)}</span>
        </div>
      </div>

      <div className="pb-extra">
        <button className="icon-btn" title="Full screen" onClick={() => nav('/now-playing')}><Icon name="maximize" size={17} /></button>
        <button className={'icon-btn' + (queueOpen ? ' icon-btn--active' : '')} title="Queue" onClick={toggleQueue}><Icon name="queue" size={18} /></button>
        <Icon name="volume" size={17} style={{ color: 'var(--muted)' }} />
        <div className="vol" onClick={onVol}><div className="vol__fill" style={{ width: volume * 100 + '%' }} /></div>
      </div>
    </div>
  );
}
