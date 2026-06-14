import Icon from './Icon.jsx';
import Cover from './Cover.jsx';
import { usePlayer } from '../player.jsx';
import { artistName, albumTitle, fmtTime } from '../data.js';

// columns: 'simple' (idx/title/like/dur) or 'album' (idx/title+cover/album/like/dur)
export default function TrackRow({ track, n, contextIds, columns = 'simple' }) {
  const { current, isPlaying, playTrack, toggle, isLiked, toggleLike } = usePlayer();
  const active = current.id === track.id;

  const gridSimple = { gridTemplateColumns: '24px 1fr 40px 52px' };
  const gridAlbum = { gridTemplateColumns: '24px 1.6fr 1fr 40px 52px' };

  const onPlay = () => (active ? toggle() : playTrack(track.id, contextIds));

  return (
    <div
      className={'track' + (active ? ' track--active' : '')}
      style={columns === 'album' ? gridAlbum : gridSimple}
      onDoubleClick={onPlay}
    >
      <button className="track__index" onClick={onPlay} style={{ background: 'none' }}>
        {active && isPlaying ? <Icon name="pause" size={13} style={{ color: 'var(--acc)' }} /> : active ? <Icon name="play" size={13} style={{ color: 'var(--acc)' }} /> : n}
      </button>

      {columns === 'album' ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
          <Cover seed={track.title} round={6} style={{ width: 36, height: 36 }} />
          <div style={{ minWidth: 0 }}>
            <div className="track__title" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{track.title}</div>
            <div className="track__sub">{artistName(track.artistId)}</div>
          </div>
        </div>
      ) : (
        <div style={{ minWidth: 0 }}>
          <div className="track__title">{track.title}</div>
          <div className="track__sub">{artistName(track.artistId)}</div>
        </div>
      )}

      {columns === 'album' && <span className="track__sub" style={{ alignSelf: 'center' }}>{albumTitle(track.albumId)}</span>}

      <button
        className={'track__like' + (isLiked(track.id) ? ' track__like--on' : '')}
        onClick={() => toggleLike(track.id)}
        style={{ background: 'none', justifySelf: 'center' }}
      >
        <Icon name={isLiked(track.id) ? 'heartFill' : 'heart'} size={16} />
      </button>
      <span className="track__meta" style={{ textAlign: 'right' }}>{fmtTime(track.dur)}</span>
    </div>
  );
}
