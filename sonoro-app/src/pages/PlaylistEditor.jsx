import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import Art from '../components/Art.jsx';
import Icon from '../components/Icon.jsx';
import { useStore } from '../store.jsx';
import { library, imageUrl } from '../api/library.js';
import { playlists } from '../api/playlists.js';

const ROOT_CAP = 4; // results shown per type before "See all"

function fmtMs(ms) {
  if (ms == null) return '--:--';
  const total = Math.round(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

// Map an album-detail track (002 shape) into a PlaylistTrack carrying album context.
function albumTrack(t, album) {
  return {
    id: t.id,
    name: t.name,
    artistName: t.artistName,
    albumId: album.id,
    albumName: album.name,
    durationMs: t.durationMs,
    hasPrimaryImage: album.hasPrimaryImage,
  };
}

// In-place playlist editor (feature 004). A unified "find something for your playlist"
// search returns artists, albums, and songs; artists and albums drill in (artist → its
// albums → its songs), and songs are added with one click. Two modes (from the store):
//  - 'create': name + description + the picker → POST a new playlist, then open it.
//  - 'edit':   the picker only → append the chosen tracks to an existing playlist.
// All data is real; a failed save surfaces an error and preserves the draft (FR-014).
export default function PlaylistEditor() {
  const { editor, closeEditor, bumpPlaylists } = useStore();
  const navigate = useNavigate();
  const creating = editor.mode === 'create';

  const [name, setName] = useState('My Playlist');
  const [description, setDescription] = useState('');
  const [chosen, setChosen] = useState([]); // PlaylistTrack[]

  const [q, setQ] = useState('');
  const [results, setResults] = useState({ artists: [], albums: [], tracks: [] });
  const [searching, setSearching] = useState(false);
  const [showAll, setShowAll] = useState({ artists: false, albums: false, tracks: false });

  // Drill-in stack: [] = search results; last entry is the open artist/album.
  const [path, setPath] = useState([]);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const current = path[path.length - 1] || null;

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const debounceRef = useRef(null);

  // Debounced unified search (FR-007). Typing returns to the search root.
  useEffect(() => {
    const term = q.trim();
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!term) { setResults({ artists: [], albums: [], tracks: [] }); setSearching(false); return undefined; }
    setSearching(true);
    debounceRef.current = setTimeout(async () => {
      try {
        const data = await library.search(term, { limit: 20 });
        setResults({ artists: data.artists || [], albums: data.albums || [], tracks: data.tracks || [] });
      } catch {
        setResults({ artists: [], albums: [], tracks: [] });
      } finally {
        setSearching(false);
      }
    }, 250);
    return () => debounceRef.current && clearTimeout(debounceRef.current);
  }, [q]);

  // Load the drilled-in artist (→ its albums) or album (→ its tracks).
  useEffect(() => {
    if (!current) { setDetail(null); return undefined; }
    let cancelled = false;
    setDetailLoading(true);
    setDetail(null);
    const p = current.type === 'artist' ? library.getArtist(current.id) : library.getAlbum(current.id);
    Promise.resolve(p)
      .then((d) => { if (!cancelled) setDetail(d); })
      .catch(() => { if (!cancelled) setDetail(null); })
      .finally(() => { if (!cancelled) setDetailLoading(false); });
    return () => { cancelled = true; };
  }, [current]);

  const chosenIds = new Set(chosen.map((t) => t.id));
  const totalMs = chosen.reduce((sum, t) => sum + (t.durationMs || 0), 0);

  const toggleTrack = (track) => {
    setChosen((cur) => (cur.some((t) => t.id === track.id) ? cur.filter((t) => t.id !== track.id) : [...cur, track]));
  };
  const addAlbumAll = (album) => {
    const tracks = (album.tracks || []).map((t) => albumTrack(t, album));
    setChosen((cur) => {
      const have = new Set(cur.map((t) => t.id));
      return [...cur, ...tracks.filter((t) => !have.has(t.id))];
    });
  };

  const onSearchChange = (v) => { setQ(v); setPath([]); setShowAll({ artists: false, albums: false, tracks: false }); };
  const openArtist = (a) => setPath((p) => [...p, { type: 'artist', id: a.id, name: a.name }]);
  const openAlbum = (a) => setPath((p) => [...p, { type: 'album', id: a.id, name: a.name }]);
  const back = () => setPath((p) => p.slice(0, -1));

  const save = async () => {
    setSaving(true);
    setSaveError(null);
    const ids = chosen.map((t) => t.id);
    try {
      if (creating) {
        const { id } = await playlists.create({ name: name.trim(), description, trackIds: ids });
        bumpPlaylists();
        closeEditor();
        navigate(`/playlist/${id}`);
      } else {
        await playlists.addItems(editor.playlistId, ids);
        bumpPlaylists();
        closeEditor();
      }
    } catch (e) {
      setSaveError(e); // keep the draft so nothing is lost (US2-6)
      setSaving(false);
    }
  };

  const canSave = chosen.length > 0 && (!creating || name.trim().length > 0) && !saving;

  // --- row renderers ---------------------------------------------------------
  const songRow = (t) => {
    const on = chosenIds.has(t.id);
    return (
      <div key={t.id} className="track" style={{ gridTemplateColumns: '40px 1fr 1fr 56px 40px' }}>
        <Art src={t.hasPrimaryImage && t.albumId ? imageUrl(t.albumId, { maxWidth: 80 }) : null} alt="" round={6} style={{ width: 36, height: 36 }} />
        <div style={{ minWidth: 0 }}>
          <div className="track__title">{t.name}</div>
          <div className="track__sub">{t.artistName}</div>
        </div>
        <span className="track__sub" style={{ alignSelf: 'center' }}>{t.albumName || ''}</span>
        <span className="track__meta" style={{ textAlign: 'right', alignSelf: 'center' }}>{fmtMs(t.durationMs)}</span>
        <button
          className={'editor__add' + (on ? ' editor__add--on' : '')}
          onClick={() => toggleTrack(t)}
          aria-label={on ? `Remove ${t.name}` : `Add ${t.name}`}
          aria-pressed={on}
          title={on ? 'Remove' : 'Add'}
        >
          <Icon name={on ? 'check' : 'plus'} size={15} />
        </button>
      </div>
    );
  };

  // A chosen track shown in the "Add tracks" section at the top — with a remove control.
  const selectedRow = (t) => (
    <div key={t.id} className="track" style={{ gridTemplateColumns: '40px 1fr 1fr 56px 40px' }}>
      <Art src={t.hasPrimaryImage && t.albumId ? imageUrl(t.albumId, { maxWidth: 80 }) : null} alt="" round={6} style={{ width: 36, height: 36 }} />
      <div style={{ minWidth: 0 }}>
        <div className="track__title">{t.name}</div>
        <div className="track__sub">{t.artistName}</div>
      </div>
      <span className="track__sub" style={{ alignSelf: 'center' }}>{t.albumName || ''}</span>
      <span className="track__meta" style={{ textAlign: 'right', alignSelf: 'center' }}>{fmtMs(t.durationMs)}</span>
      <button
        className="editor__add editor__add--on"
        onClick={() => toggleTrack(t)}
        aria-label={`Remove ${t.name}`}
        title="Remove"
      >
        <Icon name="x" size={15} />
      </button>
    </div>
  );

  const drillRow = (kind, item, onOpen, sub) => (
    <button
      key={item.id}
      className="track"
      style={{ gridTemplateColumns: '40px 1fr 40px', width: '100%', textAlign: 'left', background: 'none' }}
      onClick={onOpen}
      aria-label={`Open ${kind} ${item.name}`}
    >
      <Art
        src={item.hasPrimaryImage ? imageUrl(item.id, { maxWidth: 80 }) : null}
        alt="" round={kind === 'artist' ? 999 : 6} style={{ width: 36, height: 36 }}
      />
      <div style={{ minWidth: 0 }}>
        <div className="track__title">{item.name}</div>
        <div className="track__sub">{sub}</div>
      </div>
      <span style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', color: 'var(--faint)' }}>
        <Icon name="chevronRight" size={16} />
      </span>
    </button>
  );

  const seeAll = (type, label) => (
    <button
      className="track" style={{ gridTemplateColumns: '1fr 40px', width: '100%', textAlign: 'left', background: 'none' }}
      onClick={() => setShowAll((s) => ({ ...s, [type]: true }))}
    >
      <span className="track__title" style={{ color: 'var(--muted)' }}>{label}</span>
      <span style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', color: 'var(--faint)' }}>
        <Icon name="chevronRight" size={16} />
      </span>
    </button>
  );

  const hasResults = results.artists.length || results.albums.length || results.tracks.length;

  return (
    <div className="editor">
      <div className="editor__bar">
        <button className="btn btn--ghost" style={{ padding: '8px 16px' }} onClick={closeEditor}>
          <Icon name="chevronLeft" size={16} /> Cancel
        </button>
        <div className="mono" style={{ fontSize: 11, letterSpacing: '0.16em', color: 'var(--faint)', textTransform: 'uppercase' }}>
          {creating ? 'New playlist' : 'Add tracks'}
        </div>
        <button className="btn btn--accent" style={{ padding: '9px 22px' }} onClick={save} disabled={!canSave}>
          {creating ? 'Save playlist' : 'Add to playlist'}
        </button>
      </div>

      {saveError && (
        <div role="alert" style={{ color: '#ffb4b4', fontSize: 13, padding: '0 34px', marginBottom: 8 }}>
          {saveError.message || "Couldn't save. Your selections are still here — try again."}
        </div>
      )}

      {creating && (
        <div className="editor__head">
          <Art src={null} alt="" round={16} style={{ width: 168, height: 168, boxShadow: '0 18px 44px rgba(0,0,0,0.45)' }}>
            <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,0.5)' }}>
              <Icon name="music" size={40} />
            </span>
          </Art>
          <div style={{ flex: 1, minWidth: 0 }}>
            <label className="label" htmlFor="ed-name" style={{ marginBottom: 10, display: 'block' }}>Playlist name</label>
            <input id="ed-name" className="editor__name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Playlist name" autoFocus />
            <input className="editor__desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Add an optional description" aria-label="Playlist description" />
            <div style={{ color: 'var(--muted)', fontSize: 13, marginTop: 14 }}>
              {chosen.length} {chosen.length === 1 ? 'song' : 'songs'}{chosen.length ? ` · ${fmtMs(totalMs)}` : ''}
            </div>
          </div>
        </div>
      )}

      {!creating && (
        <div style={{ color: 'var(--muted)', fontSize: 13, padding: '0 34px', marginTop: 4 }}>
          {chosen.length} {chosen.length === 1 ? 'song selected' : 'songs selected'}
        </div>
      )}

      {/* Tracks already added to the playlist, listed at the top (remove with the ✕). */}
      {chosen.length > 0 && (
        <>
          <div className="section-head"><h2 className="section-title">Add tracks</h2></div>
          <div className="tracklist" style={{ paddingBottom: 8 }}>
            {chosen.map(selectedRow)}
          </div>
        </>
      )}

      <div className="section-head"><h2 className="section-title">Let&rsquo;s find something for your playlist</h2></div>
      <div className="input" style={{ display: 'flex', alignItems: 'center', gap: 11, height: 46, marginBottom: 12 }}>
        <Icon name="search" size={17} style={{ color: 'var(--faint)' }} />
        <input
          value={q} onChange={(e) => onSearchChange(e.target.value)} placeholder="Search your library…"
          aria-label="Search your library"
          style={{ flex: 1, background: 'none', border: 'none', outline: 'none', color: 'var(--text)', fontSize: 14.5 }}
        />
        {q && (
          <button onClick={() => onSearchChange('')} aria-label="Clear search" style={{ color: 'var(--faint)' }}>
            <Icon name="x" size={16} />
          </button>
        )}
      </div>

      <div className="tracklist" style={{ paddingBottom: 20 }}>
        {/* Drilled into an artist or album */}
        {current ? (
          <>
            <button className="btn btn--ghost" style={{ padding: '6px 12px', marginBottom: 10, alignSelf: 'flex-start' }} onClick={back} aria-label="Back">
              <Icon name="chevronLeft" size={15} /> Back
            </button>
            <div className="section-title" style={{ fontSize: 16, marginBottom: 8 }}>{current.name}</div>
            {detailLoading && <div style={{ color: 'var(--muted)', fontSize: 13, padding: '8px 0' }}>Loading…</div>}
            {!detailLoading && detail && current.type === 'artist' && (
              (detail.albums || []).length === 0
                ? <div style={{ color: 'var(--muted)', fontSize: 13, padding: '8px 0' }}>No albums for this artist.</div>
                : detail.albums.map((al) => drillRow('album', al, () => openAlbum(al), al.year ? `Album · ${al.year}` : 'Album'))
            )}
            {!detailLoading && detail && current.type === 'album' && (
              <>
                <button
                  className="btn btn--ghost" style={{ padding: '6px 12px', marginBottom: 8, alignSelf: 'flex-start' }}
                  onClick={() => addAlbumAll(detail)}
                >
                  <Icon name="plus" size={14} /> Add all songs
                </button>
                {(detail.tracks || []).map((t) => songRow(albumTrack(t, detail)))}
              </>
            )}
          </>
        ) : (
          <>
            {searching && <div style={{ color: 'var(--muted)', fontSize: 13, padding: '8px 0' }}>Searching…</div>}
            {!searching && q.trim() && !hasResults && (
              <div style={{ color: 'var(--muted)', fontSize: 13, padding: '8px 0' }}>No results for “{q.trim()}”.</div>
            )}

            {results.artists.length > 0 && (
              <>
                <div className="label" style={{ margin: '6px 0' }}>Artists</div>
                {(showAll.artists ? results.artists : results.artists.slice(0, ROOT_CAP)).map((a) => drillRow('artist', a, () => openArtist(a), 'Artist'))}
                {!showAll.artists && results.artists.length > ROOT_CAP && seeAll('artists', 'See all artists')}
              </>
            )}

            {results.albums.length > 0 && (
              <>
                <div className="label" style={{ margin: '6px 0' }}>Albums</div>
                {(showAll.albums ? results.albums : results.albums.slice(0, ROOT_CAP)).map((a) => drillRow('album', a, () => openAlbum(a), a.artistName ? `Album · ${a.artistName}` : 'Album'))}
                {!showAll.albums && results.albums.length > ROOT_CAP && seeAll('albums', 'See all albums')}
              </>
            )}

            {results.tracks.length > 0 && (
              <>
                <div className="label" style={{ margin: '6px 0' }}>Songs</div>
                {(showAll.tracks ? results.tracks : results.tracks.slice(0, ROOT_CAP)).map(songRow)}
                {!showAll.tracks && results.tracks.length > ROOT_CAP && seeAll('tracks', 'See all songs')}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
