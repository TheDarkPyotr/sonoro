import { useState } from 'react';
import Icon from './Icon.jsx';
import Art from './Art.jsx';
import AddToMenu from './AddToMenu.jsx';
import { ArtistLink, AlbumLink } from './EntityLink.jsx';
import { usePlayer } from '../player.jsx';
import { imageUrl } from '../api/library.js';
import { favorites } from '../api/favorites.js';

// Real-data track row for search results, actionable (fav/add-to-playlist).
export default function SearchResultRow({ track, contextIds }) {
  const { current, isPlaying, playTrack, toggle } = usePlayer();
  const active = current?.id === track.id;
  const [isFav, setIsFav] = useState(track.isFavorite);
  const [showAddTo, setShowAddTo] = useState(false);

  const onPlay = () => (active ? toggle() : playTrack(track.id, contextIds));

  const toggleFavorite = async () => {
    const previousFav = isFav;
    setIsFav(!isFav);
    try {
      if (previousFav) await favorites.remove(track.id);
      else await favorites.set(track.id);
    } catch (e) {
      setIsFav(previousFav);
      alert('Failed to update favorite status.');
    }
  };

  const fmtTime = (ms) => {
    if (!ms) return '0:00';
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  return (
    <div
      className={'track' + (active ? ' track--active' : '')}
      style={{ display: 'grid', gridTemplateColumns: '24px 1.6fr 1fr 40px 40px 52px', gap: 12, alignItems: 'center', cursor: 'pointer' }}
      onDoubleClick={onPlay}
      onClick={onPlay}
    >
      <button className="track__index" onClick={onPlay} style={{ background: 'none' }}>
        {active && isPlaying ? <Icon name="pause" size={13} style={{ color: 'var(--acc)' }} /> : <Icon name="play" size={13} style={{ color: 'var(--acc)' }} />}
      </button>

      <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
        <Art src={track.hasPrimaryImage && track.albumId ? imageUrl(track.albumId, { maxWidth: 80 }) : null} alt={track.name} round={6} style={{ width: 36, height: 36 }} />
        <div style={{ minWidth: 0 }}>
          <div className="track__title" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{track.name}</div>
          <div className="track__sub">
            <ArtistLink id={track.artistId} name={track.artistName} fallback="Unknown artist" className="link-sub" />
          </div>
        </div>
      </div>

      <span className="track__sub" style={{ alignSelf: 'center' }}>
        <AlbumLink id={track.albumId} name={track.albumName} fallback="Unknown Album" className="link-sub" />
      </span>
      
      <button className={'track__like' + (isFav ? ' track__like--on' : '')} onClick={toggleFavorite} style={{ background: 'none', justifySelf: 'center' }}>
        <Icon name={isFav ? 'heartFill' : 'heart'} size={16} />
      </button>

      <div style={{ position: 'relative', justifySelf: 'center' }}>
        <button className="track__like" onClick={() => setShowAddTo(!showAddTo)} style={{ background: 'none' }}>
           <Icon name="plus" size={16} />
        </button>
        {showAddTo && (
          <div style={{ position: 'absolute', right: 0, top: '100%', zIndex: 10, background: 'var(--panel)', border: '1px solid var(--line)', borderRadius: 12 }}>
            <AddToMenu trackId={track.id} onClose={() => setShowAddTo(false)} />
          </div>
        )}
      </div>

      <span className="track__meta" style={{ textAlign: 'right' }}>{fmtTime(track.durationMs)}</span>
    </div>
  );
}
