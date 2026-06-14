import Cover from '../components/Cover.jsx';
import Icon from '../components/Icon.jsx';
import { usePlayer } from '../player.jsx';
import { songs, artistName, albumTitle, fmtTime } from '../data.js';

const COLS = { display: 'grid', gridTemplateColumns: '34px 1fr 170px 170px 60px 56px', gap: 14, alignItems: 'center' };

export default function Music() {
  const { current, isPlaying, playTrack, toggle, isLiked, toggleLike } = usePlayer();
  const ids = songs.map((s) => s.id);

  return (
    <div className="page">
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 18 }}>
        <div>
          <h1 className="page__title">All songs</h1>
          <div style={{ color: 'var(--muted)', fontSize: 13 }}>{songs.length} tracks · your full library</div>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn btn--accent" style={{ padding: '9px 20px' }} onClick={() => playTrack(ids[0], ids)}>
            <Icon name="play" size={16} />Play all
          </button>
          <button className="btn btn--ghost" style={{ padding: '9px 18px' }}><Icon name="shuffle" size={16} />Shuffle</button>
        </div>
      </div>

      <div className="thead" style={COLS}>
        <span>#</span><span>Title ▾</span><span>Artist</span><span>Album</span>
        <span style={{ textAlign: 'center' }}>♥</span><span style={{ textAlign: 'right' }}>⏱</span>
      </div>

      <div className="tracklist">
        {songs.map((t, i) => {
          const active = current.id === t.id;
          return (
            <div key={t.id} className={'track' + (active ? ' track--active' : '')} style={COLS}
              onDoubleClick={() => (active ? toggle() : playTrack(t.id, ids))}>
              <button className="track__index" style={{ background: 'none' }} onClick={() => (active ? toggle() : playTrack(t.id, ids))}>
                {active && isPlaying ? <Icon name="pause" size={13} style={{ color: 'var(--acc)' }} />
                  : active ? <Icon name="play" size={13} style={{ color: 'var(--acc)' }} /> : i + 1}
              </button>
              <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
                <Cover seed={t.title} round={6} style={{ width: 34, height: 34 }} />
                <span className="track__title" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.title}</span>
              </div>
              <span style={{ color: 'var(--muted)', fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{artistName(t.artistId)}</span>
              <span style={{ color: 'var(--muted)', fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{albumTitle(t.albumId)}</span>
              <button className={'track__like' + (isLiked(t.id) ? ' track__like--on' : '')} style={{ background: 'none', justifySelf: 'center' }} onClick={() => toggleLike(t.id)}>
                <Icon name={isLiked(t.id) ? 'heartFill' : 'heart'} size={16} />
              </button>
              <span className="track__meta" style={{ textAlign: 'right' }}>{fmtTime(t.dur)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
