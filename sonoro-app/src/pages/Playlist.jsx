import { useParams } from 'react-router-dom';
import Cover from '../components/Cover.jsx';
import Icon from '../components/Icon.jsx';
import TrackRow from '../components/TrackRow.jsx';
import { usePlayer } from '../player.jsx';
import { useStore } from '../store.jsx';
import { playlists, songsByIds, fmtTime } from '../data.js';

export default function Playlist() {
  const { id } = useParams();
  const { userPlaylists, extraTracks } = useStore();
  const pl = [...userPlaylists, ...playlists].find((p) => p.id === id) || playlists[0];
  const allIds = [...new Set([...pl.trackIds, ...(extraTracks[pl.id] || [])])];
  const tracks = songsByIds(allIds);
  const total = tracks.reduce((s, t) => s + t.dur, 0);
  const { playQueue } = usePlayer();

  return (
    <div>
      <div style={{ position: 'relative', height: 236, display: 'flex', alignItems: 'flex-end', gap: 24, padding: '32px 34px 26px', background: 'linear-gradient(160deg, #3a4216 0%, #232a14 50%, var(--bg) 100%)' }}>
        <Cover seed={pl.seed} kind="playlist" style={{ width: 172, height: 172, boxShadow: '0 18px 44px rgba(0,0,0,0.5)' }}>
          <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--acc)', fontSize: 40 }}>
            <Icon name="heart" size={40} />
          </span>
        </Cover>
        <div style={{ paddingBottom: 8 }}>
          <div className="label" style={{ color: '#dfeebf' }}>Playlist</div>
          <h1 className="display" style={{ fontWeight: 700, fontSize: 54, lineHeight: 0.95, margin: '0 0 12px' }}>{pl.title}</h1>
          <div style={{ color: '#e7ecd8', fontSize: 13.5 }}>Made by {pl.owner} · {tracks.length} songs · {fmtTime(total)}</div>
        </div>
      </div>

      <div className="page" style={{ paddingTop: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 16 }}>
          <button className="play-btn" style={{ width: 54, height: 54 }} onClick={() => playQueue(allIds, 0)}><Icon name="play" size={20} /></button>
          <button className="icon-btn icon-btn--active"><Icon name="heart" size={22} /></button>
          <button className="icon-btn"><Icon name="shuffle" size={20} /></button>
          <button className="icon-btn"><Icon name="more" size={20} /></button>
        </div>

        <div className="thead" style={{ gridTemplateColumns: '24px 1.6fr 1fr 40px 52px' }}>
          <span>#</span><span>Title</span><span>Album</span><span style={{ textAlign: 'center' }}>♥</span><span style={{ textAlign: 'right' }}>⏱</span>
        </div>
        <div className="tracklist">
          {tracks.map((t, i) => <TrackRow key={t.id} track={t} n={i + 1} contextIds={allIds} columns="album" />)}
        </div>

        <p style={{ color: 'var(--muted)', fontSize: 13, lineHeight: 1.55, marginTop: 22, maxWidth: 520 }}>{pl.desc}</p>
      </div>
    </div>
  );
}
