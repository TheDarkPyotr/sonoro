import { useParams } from 'react-router-dom';
import Cover from '../components/Cover.jsx';
import Icon from '../components/Icon.jsx';
import TrackRow from '../components/TrackRow.jsx';
import AlbumCard from '../components/AlbumCard.jsx';
import { usePlayer } from '../player.jsx';
import { artistById, albumsByArtist, songs } from '../data.js';

// VARIANT A — Portrait split + top songs
export default function Artist() {
  const { id } = useParams();
  const artist = artistById(id) || artistById('a1');
  const discography = albumsByArtist(artist.id);
  const top = songs.filter((s) => s.artistId === artist.id).slice(0, 5);
  const topIds = top.map((s) => s.id);
  const { playQueue } = usePlayer();

  return (
    <div className="artistA">
      {/* portrait panel */}
      <div className="artistA__portrait">
        <Cover seed={artist.seed} kind="artist" round={0} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
        <div style={{ position: 'absolute', inset: 0, background: 'repeating-linear-gradient(120deg, rgba(255,255,255,0.02), rgba(255,255,255,0.02) 20px, transparent 20px, transparent 40px)' }} />
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(0deg, rgba(12,13,17,0.92) 6%, transparent 50%)' }} />
        <span className="cover__label" style={{ top: 14, left: 14, bottom: 'auto', right: 'auto' }}>artist portrait</span>
        <div style={{ position: 'absolute', left: 30, bottom: 34 }}>
          <div className="eyebrow" style={{ marginBottom: 10 }}>Verified artist</div>
          <h1 className="display" style={{ fontWeight: 700, fontSize: 64, lineHeight: 0.9, margin: 0, color: '#fff' }}>{artist.name}</h1>
        </div>
      </div>

      {/* info */}
      <div className="artistA__info">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
          <button className="btn btn--accent" onClick={() => playQueue(topIds, 0)}><Icon name="play" size={16} />Play</button>
          <button className="btn btn--ghost"><Icon name="shuffle" size={16} />Shuffle</button>
          <button className="btn btn--ghost">Follow · {artist.listeners}</button>
        </div>

        <p style={{ color: 'var(--muted)', fontSize: 13.5, lineHeight: 1.6, margin: '0 0 24px', maxWidth: 460 }}>{artist.bio}</p>

        <div className="section-head" style={{ marginTop: 0 }}><h2 className="section-title">Top songs</h2><span className="see-all">See all</span></div>
        <div className="tracklist" style={{ marginBottom: 8 }}>
          {top.map((t, i) => <TrackRow key={t.id} track={t} n={i + 1} contextIds={topIds} columns="album" />)}
        </div>

        <div className="section-head"><h2 className="section-title">Albums</h2></div>
        <div className="grid grid--4">
          {discography.map((a) => <AlbumCard key={a.id} album={a} sub={`${a.year}`} />)}
        </div>

        {/* About the artist — Jellyfin metadata over the artist image */}
        <div className="section-head"><h2 className="section-title">About</h2></div>
        <div className="about">
          <Cover seed={artist.seed} kind="artist" round={0} className="about__bg" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
          <div className="about__scrim" />
          <div className="about__body">
            <div className="about__listeners">{artist.listeners} monthly listeners</div>
            <p className="about__bio">{artist.bio}</p>
            <div className="about__meta">
              {[['Genres', (artist.genres || ['Indie', 'Alt-pop']).join(', ')], ['From', artist.from || 'Auckland, NZ'], ['Active since', artist.since || '2015'], ['Albums', discography.length]].map(([k, v]) => (
                <div key={k} className="about__cell"><div className="about__k">{k}</div><div className="about__v">{v}</div></div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
