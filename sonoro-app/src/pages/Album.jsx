import { useParams, Link } from 'react-router-dom';
import Cover from '../components/Cover.jsx';
import Icon from '../components/Icon.jsx';
import TrackRow from '../components/TrackRow.jsx';
import { usePlayer } from '../player.jsx';
import { albumById, artistById, songsByIds, fmtTime } from '../data.js';

export default function Album() {
  const { id } = useParams();
  const album = albumById(id) || albumById('al1');
  const artist = artistById(album.artistId);
  const tracks = songsByIds(album.trackIds);
  const { playQueue, current, isPlaying, toggle } = usePlayer();
  const total = tracks.reduce((s, t) => s + t.dur, 0);
  const playingThis = album.trackIds.includes(current.id);

  return (
    <div>
      {/* tinted header */}
      <div style={{ position: 'relative', height: 280 }}>
        <Cover seed={album.seed} round={0} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', filter: 'saturate(1.1)' }} />
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(12,13,17,0.35), rgba(12,13,17,0.7) 60%, var(--bg))' }} />
        <div style={{ position: 'relative', display: 'flex', alignItems: 'flex-end', gap: 26, padding: '36px 34px 26px', height: '100%' }}>
          <Cover seed={album.seed} style={{ width: 188, height: 188, boxShadow: '0 20px 50px rgba(0,0,0,0.6)' }} label="cover art" />
          <div style={{ paddingBottom: 8 }}>
            <div className="label" style={{ color: '#e7e2c8' }}>Album</div>
            <h1 className="display" style={{ fontWeight: 700, fontSize: 56, lineHeight: 0.95, margin: '0 0 14px' }}>{album.title}</h1>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
              <Cover seed={artist.seed} kind="artist" round={99} style={{ width: 24, height: 24 }} />
              <Link to={`/artist/${artist.id}`} style={{ fontWeight: 600 }}>{artist.name}</Link>
              <span style={{ color: '#cdc8bc' }}>· {album.year} · {tracks.length} tracks · {fmtTime(total)}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="page" style={{ paddingTop: 22 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20 }}>
          <button className="play-btn" style={{ width: 54, height: 54 }} onClick={() => (playingThis ? toggle() : playQueue(album.trackIds, 0))}>
            <Icon name={playingThis && isPlaying ? 'pause' : 'play'} size={20} />
          </button>
          <button className="icon-btn icon-btn--active"><Icon name="heart" size={22} /></button>
          <button className="icon-btn"><Icon name="more" size={22} /></button>
        </div>

        <div className="thead" style={{ gridTemplateColumns: '24px 1fr 40px 52px' }}>
          <span>#</span><span>Title</span><span style={{ textAlign: 'center' }}>♥</span><span style={{ textAlign: 'right' }}>⏱</span>
        </div>
        <div className="tracklist">
          {tracks.map((t, i) => (
            <TrackRow key={t.id} track={t} n={i + 1} contextIds={album.trackIds} />
          ))}
        </div>

        <p style={{ color: 'var(--muted)', fontSize: 13, lineHeight: 1.55, marginTop: 24, maxWidth: 520 }}>{album.blurb}</p>
      </div>
    </div>
  );
}
