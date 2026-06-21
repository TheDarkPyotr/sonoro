import { Link } from 'react-router-dom';
import Art from './Art.jsx';
import Icon from './Icon.jsx';
import { FavoriteButton } from './FavoriteButton.jsx';
import { ArtistNav } from './EntityLink.jsx';
import { imageUrl } from '../api/library.js';

// Real-data library cards built on the existing `.card` / `.feat` design tokens.
// `onPlay` is optional: when provided, a hover play button is shown that starts playback
// via the caller's player intent (FR-007, SC-003). Existing callers that omit it are
// unchanged.

export function AlbumCard({ album, sub, onPlay }) {
  return (
    <Link className="card" to={`/album/${album.id}`}>
      <div className="card__art">
        <Art src={album.hasPrimaryImage ? imageUrl(album.id, { maxWidth: 320 }) : null} alt={album.name} />
        {onPlay && (
          <button
            className="play-btn card__play"
            aria-label={`Play ${album.name}`}
            onClick={(e) => { e.preventDefault(); onPlay(album); }}
          >
            <Icon name="play" size={16} />
          </button>
        )}
        <FavoriteButton id={album.id} isFavorite={album.isFavorite} kind="album" style={{ position: 'absolute', bottom: 4, right: 4 }} />
      </div>
      <div className="card__title">{album.name}</div>
      <div className="card__sub">
        {sub != null ? sub : <ArtistNav id={album.artistId} name={album.artistName} fallback="Album" className="link-sub" />}
      </div>
    </Link>
  );
}

export function ArtistCard({ artist, onPlay }) {
  return (
    <Link className="card artist-card" to={`/artist/${artist.id}`}>
      <div className="card__art">
        <Art
          src={artist.hasPrimaryImage ? imageUrl(artist.id, { maxWidth: 320 }) : null}
          alt={artist.name}
          round={999}
          style={{ borderRadius: '50%' }}
        />
        {onPlay && (
          <button
            className="play-btn card__play"
            aria-label={`Play ${artist.name}`}
            onClick={(e) => { e.preventDefault(); onPlay(artist); }}
          >
            <Icon name="play" size={16} />
          </button>
        )}
        <FavoriteButton id={artist.id} isFavorite={artist.isFavorite} kind="artist" style={{ position: 'absolute', bottom: 4, right: 4 }} />
      </div>
      <div className="card__title" style={{ textAlign: 'center' }}>{artist.name}</div>
      <div className="card__sub" style={{ textAlign: 'center' }}>Artist</div>
    </Link>
  );
}

// Large feature tile (reference `.feat`): full-bleed cover with a header (thumb + title +
// kind · artist) and a hover play button. Real-data, props-driven from an AlbumSummary.
export function FeatureCard({ album, kind = 'Album', onPlay }) {
  const cover = album.hasPrimaryImage ? imageUrl(album.id, { maxWidth: 640 }) : null;
  return (
    <Link className="feat" to={`/album/${album.id}`}>
      <div className="feat__art"><Art src={cover} alt={album.name} round={0} style={{ width: '100%', height: '100%' }} /></div>
      <div className="feat__scrim" />
      <div className="feat__head">
        <Art src={cover} alt="" round={6} style={{ width: 54, height: 54, flexShrink: 0 }} />
        <div className="feat__info">
          <div className="feat__title">{album.name}</div>
          <div className="feat__meta"><span>{kind}</span> · <ArtistNav id={album.artistId} name={album.artistName} fallback="Unknown" className="link-sub" /></div>
        </div>
      </div>
      {onPlay && (
        <button
          className="play-btn feat__play"
          aria-label={`Play ${album.name}`}
          onClick={(e) => { e.preventDefault(); onPlay(album); }}
        >
          <Icon name="play" size={18} />
        </button>
      )}
    </Link>
  );
}
