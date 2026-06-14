import { useState } from 'react';
import Cover from '../components/Cover.jsx';
import Icon from '../components/Icon.jsx';
import { useStore } from '../store.jsx';
import { usePlayer } from '../player.jsx';
import { songs, albums, artistName, albumTitle, fmtTime } from '../data.js';

// In-place "create playlist" editor. Rendered over the main content area
// (no route change, no reload) while store.editor.open is true.
export default function PlaylistEditor() {
  const { draft, updateDraft, toggleDraftTrack, addAlbumToDraft, savePlaylist, closeEditor } = useStore();
  const { playQueue } = usePlayer();
  const [q, setQ] = useState('');
  if (!draft) return null;

  const query = q.trim().toLowerCase();
  const results = songs.filter(
    (s) => !query || s.title.toLowerCase().includes(query) || artistName(s.artistId).toLowerCase().includes(query)
  );
  const chosen = draft.trackIds;
  const total = chosen.reduce((sum, id) => sum + (songs.find((s) => s.id === id)?.dur || 0), 0);

  return (
    <div className="editor">
      {/* top bar */}
      <div className="editor__bar">
        <button className="btn btn--ghost" style={{ padding: '8px 16px' }} onClick={closeEditor}>
          <Icon name="chevronLeft" size={16} /> Cancel
        </button>
        <div className="mono" style={{ fontSize: 11, letterSpacing: '0.16em', color: 'var(--faint)', textTransform: 'uppercase' }}>
          New playlist
        </div>
        <button className="btn btn--accent" style={{ padding: '9px 22px' }} onClick={savePlaylist} disabled={!chosen.length}>
          Save playlist
        </button>
      </div>

      {/* header — cover + editable meta */}
      <div className="editor__head">
        <Cover seed={draft.seed} kind="playlist" style={{ width: 168, height: 168, borderRadius: 16, boxShadow: '0 18px 44px rgba(0,0,0,0.45)' }}>
          <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,0.5)' }}>
            <Icon name="music" size={40} />
          </span>
        </Cover>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="label" style={{ marginBottom: 10 }}>Playlist name</div>
          <input
            className="editor__name"
            value={draft.name}
            onChange={(e) => updateDraft({ name: e.target.value })}
            placeholder="Playlist name"
            autoFocus
          />
          <input
            className="editor__desc"
            value={draft.desc}
            onChange={(e) => updateDraft({ desc: e.target.value })}
            placeholder="Add an optional description"
          />
          <div style={{ color: 'var(--muted)', fontSize: 13, marginTop: 14 }}>
            {chosen.length} {chosen.length === 1 ? 'song' : 'songs'}{chosen.length ? ` · ${fmtTime(total)}` : ''}
          </div>
        </div>
      </div>

      {/* quick-add albums */}
      <div className="section-head" style={{ marginTop: 4 }}><h2 className="section-title">Add a whole album</h2></div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', padding: '0 34px' }}>
        {albums.map((a) => (
          <button key={a.id} className="editor__album" onClick={() => addAlbumToDraft(a.trackIds)}>
            <Cover seed={a.seed} round={8} style={{ width: 40, height: 40 }} />
            <div style={{ textAlign: 'left' }}>
              <div style={{ fontSize: 13, fontWeight: 600 }}>{a.title}</div>
              <div style={{ color: 'var(--muted)', fontSize: 11 }}>{artistName(a.artistId)}</div>
            </div>
            <Icon name="plus" size={16} style={{ color: 'var(--acc)' }} />
          </button>
        ))}
      </div>

      {/* search + add songs */}
      <div className="section-head"><h2 className="section-title">Add songs</h2></div>
      <div className="input" style={{ display: 'flex', alignItems: 'center', gap: 11, height: 46, marginBottom: 12 }}>
        <Icon name="search" size={17} style={{ color: 'var(--faint)' }} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your library…"
          style={{ flex: 1, background: 'none', border: 'none', outline: 'none', color: 'var(--text)', fontSize: 14.5 }} />
      </div>

      <div className="tracklist" style={{ paddingBottom: 20 }}>
        {results.map((t) => {
          const on = chosen.includes(t.id);
          return (
            <div key={t.id} className="track" style={{ gridTemplateColumns: '40px 1fr 1fr 56px 40px' }}>
              <Cover seed={t.title} round={6} style={{ width: 36, height: 36 }} />
              <div style={{ minWidth: 0 }}>
                <div className="track__title">{t.title}</div>
                <div className="track__sub">{artistName(t.artistId)}</div>
              </div>
              <span className="track__sub" style={{ alignSelf: 'center' }}>{albumTitle(t.albumId)}</span>
              <span className="track__meta" style={{ textAlign: 'right', alignSelf: 'center' }}>{fmtTime(t.dur)}</span>
              <button
                className={'editor__add' + (on ? ' editor__add--on' : '')}
                onClick={() => toggleDraftTrack(t.id)}
                title={on ? 'Remove' : 'Add'}
              >
                <Icon name={on ? 'check' : 'plus'} size={15} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
