import { Link, useNavigate } from 'react-router-dom';

// Clickable artist / album names that redirect to the resource when an id is known, and
// degrade to plain text when it isn't. `stopPropagation` lets them live inside click-to-play
// rows (search results, queue) without also triggering playback. Used everywhere a track's
// artist or album is shown (feature 007 — clickable entities across all surfaces).

export function ArtistLink({ id, name, className, fallback, onClick }) {
  if (!name) return fallback ? <span className={className}>{fallback}</span> : null;
  if (!id) return <span className={className}>{name}</span>;
  return (
    <Link to={`/artist/${id}`} className={className} title={`Go to ${name}`} onClick={(e) => { e.stopPropagation(); onClick?.(e); }}>
      {name}
    </Link>
  );
}

export function AlbumLink({ id, name, className, fallback, onClick }) {
  const label = name || fallback;
  if (!label) return null;
  if (!id) return <span className={className}>{label}</span>;
  return (
    <Link to={`/album/${id}`} className={className} title={`Open ${label}`} onClick={(e) => { e.stopPropagation(); onClick?.(e); }}>
      {label}
    </Link>
  );
}

// "Artist · Album" sub-line, each part independently clickable. Renders just the artist when
// there is no album. Used in the queue and search rows.
export function TrackSubLine({ artistId, artistName, albumId, albumName, className }) {
  return (
    <span className={className}>
      <ArtistLink id={artistId} name={artistName} fallback="Unknown artist" className="link-sub" />
      {albumName ? <> · <AlbumLink id={albumId} name={albumName} className="link-sub" /></> : null}
    </span>
  );
}

// Anchor-safe variants: a clickable name that navigates programmatically instead of rendering
// an <a>. Use these inside an existing <Link> (e.g. a card) where a nested <a> would be invalid.
export function ArtistNav({ id, name, className, fallback }) {
  const navigate = useNavigate();
  if (!name) return fallback ? <span className={className}>{fallback}</span> : null;
  if (!id) return <span className={className}>{name}</span>;
  const go = (e) => { e.preventDefault(); e.stopPropagation(); navigate(`/artist/${id}`); };
  return (
    <span className={className} role="link" tabIndex={0} title={`Go to ${name}`} style={{ cursor: 'pointer' }}
      onClick={go} onKeyDown={(e) => { if (e.key === 'Enter') go(e); }}>
      {name}
    </span>
  );
}
