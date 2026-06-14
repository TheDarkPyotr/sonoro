import Cover from '../components/Cover.jsx';
import Icon from '../components/Icon.jsx';
import TrackRow from '../components/TrackRow.jsx';
import { usePlayer } from '../player.jsx';
import { songs, fmtTime } from '../data.js';

export default function Favorites() {
  const { liked, playQueue } = usePlayer();
  const tracks = songs.filter((s) => liked.has(s.id));
  const ids = tracks.map((t) => t.id);
  const total = tracks.reduce((s, t) => s + t.dur, 0);

  return (
    <div>
      <div style={{ position: 'relative', height: 226, display: 'flex', alignItems: 'flex-end', gap: 24, padding: '32px 34px 26px', background: 'linear-gradient(150deg, #3d2030 0%, #261424 50%, var(--bg) 100%)' }}>
        <div style={{ width: 166, height: 166, borderRadius: 12, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(140deg, var(--acc), #5a7a00)', color: 'var(--acc-ink)', boxShadow: '0 18px 44px rgba(0,0,0,0.5)' }}>
          <Icon name="heartFill" size={54} />
        </div>
        <div style={{ paddingBottom: 8 }}>
          <div className="label" style={{ color: '#eccfe0' }}>Smart playlist</div>
          <h1 className="display" style={{ fontWeight: 700, fontSize: 54, lineHeight: 0.95, margin: '0 0 12px' }}>Liked Songs</h1>
          <div style={{ color: '#eadfe6', fontSize: 13.5 }}>{tracks.length} songs · {fmtTime(total)} · auto-updates</div>
        </div>
      </div>

      <div className="page" style={{ paddingTop: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 16 }}>
          <button className="play-btn" style={{ width: 52, height: 52 }} onClick={() => playQueue(ids, 0)} disabled={!ids.length}><Icon name="play" size={19} /></button>
          <button className="icon-btn"><Icon name="shuffle" size={20} /></button>
          <div className="search-pill" style={{ maxWidth: 240, marginLeft: 'auto' }}><Icon name="search" size={15} />Filter</div>
        </div>

        {tracks.length === 0 ? (
          <div style={{ color: 'var(--muted)', fontSize: 14, padding: '30px 0' }}>No liked songs yet — tap the ♥ on any track.</div>
        ) : (
          <>
            <div className="thead" style={{ gridTemplateColumns: '24px 1.6fr 1fr 40px 52px' }}>
              <span>#</span><span>Title</span><span>Album</span><span style={{ textAlign: 'center' }}>♥</span><span style={{ textAlign: 'right' }}>⏱</span>
            </div>
            <div className="tracklist">
              {tracks.map((t, i) => <TrackRow key={t.id} track={t} n={i + 1} contextIds={ids} columns="album" />)}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
