import { useParams, Link } from 'react-router-dom';
import Art from '../components/Art.jsx';
import Icon from '../components/Icon.jsx';
import { ArtistLink } from '../components/EntityLink.jsx';
import { library, imageUrl } from '../api/library.js';
import { useAsync } from '../hooks/useAsync.js';
import { usePlayer } from '../player.jsx';
import { Loading, ErrorState, Empty } from '../components/AsyncState.jsx';

function fmtMs(ms) {
  if (ms == null) return '--:--';
  const total = Math.round(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

// A single album with its ordered, playable track list (FR-003, US2; queue + play in US3).
export default function Album() {
  const { id } = useParams();
  const { loading, error, data: album, retry } = useAsync(() => library.getAlbum(id), [id]);
  const { playTracks, current, isPlaying, toggle } = usePlayer();

  if (loading) return <Loading label="Loading album…" />;
  if (error) {
    if (error.code === 'not_found') {
      return <div className="page"><Empty title="Album not found" sub="This album may have been removed from your library." /></div>;
    }
    return <ErrorState error={error} onRetry={retry} />;
  }

  const cover = album.hasPrimaryImage ? imageUrl(album.id, { maxWidth: 600 }) : null;
  const totalMs = album.tracks.reduce((sum, t) => sum + (t.durationMs || 0), 0);
  const multiDisc = album.tracks.some((t) => (t.discNumber ?? 1) > 1);

  // Map this album's tracks into queue items carrying album context (for now-playing art).
  const toQueue = () =>
    album.tracks.map((t) => ({
      id: t.id,
      name: t.name,
      artistName: t.artistName,
      artistId: t.artistId || album.artistId,
      albumId: album.id,
      albumName: album.name,
      durationMs: t.durationMs,
      hasAlbumImage: album.hasPrimaryImage,
    }));

  const albumIds = new Set(album.tracks.map((t) => t.id));
  const playingThisAlbum = current && albumIds.has(current.id);

  const playAlbum = () => {
    if (playingThisAlbum) { toggle(); return; }
    if (album.tracks.length) playTracks(toQueue(), 0);
  };
  const playFrom = (i) => playTracks(toQueue(), i);

  return (
    <div>
      {/* tinted header */}
      <div style={{ position: 'relative', height: 280 }}>
        {/* decorative full-bleed backdrop — the foreground cover carries the alt text */}
        <Art src={cover} alt="" round={0} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', filter: 'saturate(1.1)' }} />
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(12,13,17,0.35), rgba(12,13,17,0.7) 60%, var(--bg))' }} />
        <div style={{ position: 'relative', display: 'flex', alignItems: 'flex-end', gap: 26, padding: '36px 34px 26px', height: '100%' }}>
          <Art src={cover} alt={album.name} style={{ width: 188, height: 188, boxShadow: '0 20px 50px rgba(0,0,0,0.6)' }} />
          <div style={{ paddingBottom: 8 }}>
            <div className="label" style={{ color: '#e7e2c8' }}>Album</div>
            <h1 className="display" style={{ fontWeight: 700, fontSize: 56, lineHeight: 0.95, margin: '0 0 14px' }}>{album.name}</h1>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
              {album.artistId ? (
                <Link to={`/artist/${album.artistId}`} style={{ fontWeight: 600 }}>{album.artistName}</Link>
              ) : (
                <span style={{ fontWeight: 600 }}>{album.artistName || 'Unknown artist'}</span>
              )}
              <span style={{ color: '#cdc8bc' }}>
                {album.year ? `· ${album.year} ` : ''}· {album.trackCount} tracks · {fmtMs(totalMs)}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="page" style={{ paddingTop: 22 }}>
        {album.tracks.length === 0 ? (
          <Empty title="No tracks" sub="This album has no tracks in your library." />
        ) : (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20 }}>
              <button className="play-btn" style={{ width: 54, height: 54 }} onClick={playAlbum}
                aria-label={playingThisAlbum && isPlaying ? 'Pause album' : 'Play album'}>
                <Icon name={playingThisAlbum && isPlaying ? 'pause' : 'play'} size={20} />
              </button>
            </div>

            <div className="thead" style={{ gridTemplateColumns: '24px 1fr 52px' }}>
              <span>#</span><span>Title</span><span style={{ textAlign: 'right' }}>⏱</span>
            </div>
            <div className="tracklist">
              {album.tracks.map((t, i) => {
                const active = current && current.id === t.id;
                return (
                  <div key={t.id} className={'track' + (active ? ' track--active' : '')} style={{ gridTemplateColumns: '24px 1fr 52px' }}
                    onDoubleClick={() => playFrom(i)}>
                    <button className="track__index" style={{ background: 'none' }} onClick={() => (active ? toggle() : playFrom(i))}
                      aria-label={active && isPlaying ? `Pause ${t.name}` : `Play ${t.name}`}>
                      {active && isPlaying ? <Icon name="pause" size={13} style={{ color: 'var(--acc)' }} />
                        : active ? <Icon name="play" size={13} style={{ color: 'var(--acc)' }} />
                          : (multiDisc && t.discNumber ? `${t.discNumber}.${t.trackNumber ?? i + 1}` : (t.trackNumber ?? i + 1))}
                    </button>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
                      <Art src={cover} alt="" round={6} style={{ width: 38, height: 38, flexShrink: 0 }} />
                      <div style={{ minWidth: 0 }}>
                        <div className="track__title" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.name}</div>
                        <div className="track__sub">
                          <ArtistLink id={t.artistId || album.artistId} name={t.artistName} fallback={album.artistName || 'Unknown artist'} className="link-sub" />
                        </div>
                      </div>
                    </div>
                    <span className="track__meta" style={{ textAlign: 'right' }}>{fmtMs(t.durationMs)}</span>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
