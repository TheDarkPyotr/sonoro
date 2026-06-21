import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Art from '../components/Art.jsx';
import Icon from '../components/Icon.jsx';
import { ArtistLink, AlbumLink } from '../components/EntityLink.jsx';
import { imageUrl } from '../api/library.js';
import { playlists } from '../api/playlists.js';
import { usePlayer } from '../player.jsx';
import { useStore } from '../store.jsx';
import { Loading, ErrorState, Empty } from '../components/AsyncState.jsx';

function fmtMs(ms) {
  if (ms == null) return '--:--';
  const total = Math.round(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function fmtTotal(ms) {
  const total = Math.round((ms || 0) / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  if (h > 0) return `${h} hr ${m} min`;
  return `${m} min`;
}

// A single playlist: its real tracks (FR-002/FR-003), play through the 003 engine
// (FR-004/FR-005), and inline edit/delete (FR-009–FR-012). Playlist data lives on the
// server; this page is a pure function of it and re-reads after every write (FR-013).
export default function Playlist() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { playlistsVersion, bumpPlaylists, openAddTracks } = useStore();
  const { playTracks, current, isPlaying, toggle } = usePlayer();

  // The playlist is fetched once per id; edits update it IN PLACE (optimistically) so
  // removing/reordering is transparent — never a full-page spinner or reset (FR-013/FR-014).
  const [pl, setPl] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Edit/delete UI state (kept local; the server is the source of truth).
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  // `soft` reloads in the background without clearing the current view (no spinner flash).
  const load = useCallback(async ({ soft = false } = {}) => {
    if (!soft) { setLoading(true); setError(null); }
    try {
      const data = await playlists.get(id);
      setPl(data);
    } catch (e) {
      if (soft) setActionError(e);
      else setError(e);
    } finally {
      if (!soft) setLoading(false);
    }
  }, [id]);

  // Initial load (and reload when the id changes).
  useEffect(() => { load(); }, [load]);

  // A change made ELSEWHERE (e.g. the "add tracks" editor) bumps the version → pick it up
  // with a background reload, never a full-page spinner. The page's own edits already update
  // in place, so they set `selfBump` to skip this reload (no refetch, no flicker).
  const lastVersion = useRef(playlistsVersion);
  const selfBump = useRef(false);
  useEffect(() => {
    if (playlistsVersion !== lastVersion.current) {
      lastVersion.current = playlistsVersion;
      if (selfBump.current) { selfBump.current = false; return; }
      load({ soft: true });
    }
  }, [playlistsVersion, load]);

  if (loading) return <Loading label="Loading playlist…" />;
  if (error) {
    if (error.code === 'not_found') {
      return (
        <div className="page">
          <Empty title="Playlist not found" sub="This playlist may have been removed from your server." />
        </div>
      );
    }
    return <ErrorState error={error} onRetry={() => load()} />;
  }

  const items = pl.items || [];
  const cover = pl.hasPrimaryImage ? imageUrl(pl.id, { maxWidth: 600 }) : null;

  // Map playlist entries → queue items carrying album context (for now-playing art).
  const toQueue = () =>
    items.map((it) => ({
      id: it.track.id,
      name: it.track.name,
      artistName: it.track.artistName,
      artistId: it.track.artistId,
      albumId: it.track.albumId,
      albumName: it.track.albumName,
      durationMs: it.track.durationMs,
      hasAlbumImage: it.track.hasPrimaryImage,
    }));

  const playlistIds = new Set(items.map((it) => it.track.id));
  const playingThis = current && playlistIds.has(current.id);

  const playAll = () => {
    if (playingThis) { toggle(); return; }
    if (items.length) playTracks(toQueue(), 0);
  };
  const playFrom = (i) => playTracks(toQueue(), i);

  // Recompute the derived summary so the header stays consistent after an in-place edit.
  const withSummary = (p, nextItems) => ({
    ...p,
    items: nextItems,
    trackCount: nextItems.length,
    durationMs: nextItems.reduce((s, it) => s + (it.track.durationMs || 0), 0),
  });

  // Apply an edit OPTIMISTICALLY: update the view now (no refetch, no spinner), fire the API
  // in the background, and roll back to the prior state with a clear message on failure
  // (FR-014). On success, bump so the sidebar's counts stay in sync (reconciles via a soft,
  // invisible reload — never a page refresh).
  const optimistic = (patch, apiCall) => {
    const prev = pl;
    setActionError(null);
    setBusy(true);
    setPl((p) => (typeof patch === 'function' ? patch(p) : { ...p, ...patch }));
    Promise.resolve()
      .then(apiCall)
      .then(() => { selfBump.current = true; bumpPlaylists(); })
      .catch((e) => { setPl(prev); setActionError(e); })
      .finally(() => setBusy(false));
  };

  const startEdit = () => {
    setName(pl.name || '');
    setDescription(pl.description || '');
    setActionError(null);
    setEditing(true);
  };
  const saveDetails = () => {
    const newName = name.trim();
    if (!newName) return;
    optimistic({ name: newName, description }, () => playlists.update(pl.id, { name: newName, description }));
    setEditing(false);
  };
  const removeEntry = (playlistItemId) =>
    optimistic(
      (p) => withSummary(p, p.items.filter((it) => it.playlistItemId !== playlistItemId)),
      () => playlists.removeItems(pl.id, [playlistItemId]),
    );
  const move = (from, dir) => {
    const to = from + dir;
    if (to < 0 || to >= items.length) return;
    const playlistItemId = items[from].playlistItemId;
    optimistic(
      (p) => {
        const a = [...p.items];
        const [m] = a.splice(from, 1);
        a.splice(to, 0, m);
        return { ...p, items: a };
      },
      () => playlists.moveItem(pl.id, playlistItemId, to),
    );
  };
  const doDelete = () => {
    setBusy(true);
    setActionError(null);
    playlists.remove(pl.id)
      .then(() => { bumpPlaylists(); navigate('/'); })
      .catch((e) => { setActionError(e); setBusy(false); });
  };

  return (
    <div>
      <div
        style={{
          position: 'relative', height: 236, display: 'flex', alignItems: 'flex-end', gap: 24,
          padding: '32px 34px 26px',
          background: 'linear-gradient(160deg, #3a4216 0%, #232a14 50%, var(--bg) 100%)',
        }}
      >
        <Art src={cover} alt={pl.name} round={14} style={{ width: 172, height: 172, boxShadow: '0 18px 44px rgba(0,0,0,0.5)' }}>
          {!cover && (
            <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--acc)' }}>
              <Icon name="music" size={40} />
            </span>
          )}
        </Art>
        <div style={{ paddingBottom: 8 }}>
          <div className="label" style={{ color: '#dfeebf' }}>Playlist</div>
          <h1 className="display" style={{ fontWeight: 700, fontSize: 54, lineHeight: 0.95, margin: '0 0 12px' }}>{pl.name}</h1>
          <div style={{ color: '#e7ecd8', fontSize: 13.5 }}>
            {pl.owner ? `Made by ${pl.owner} · ` : ''}{items.length} {items.length === 1 ? 'song' : 'songs'}
            {items.length ? ` · ${fmtTotal(pl.durationMs)}` : ''}
          </div>
        </div>
      </div>

      <div className="page" style={{ paddingTop: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 16 }}>
          <button
            className="play-btn" style={{ width: 54, height: 54 }} onClick={playAll}
            disabled={!items.length}
            aria-label={playingThis && isPlaying ? 'Pause playlist' : 'Play playlist'}
          >
            <Icon name={playingThis && isPlaying ? 'pause' : 'play'} size={20} />
          </button>
          <button className="icon-btn" onClick={() => openAddTracks(pl.id)} aria-label="Add tracks to playlist" title="Add tracks">
            <Icon name="plus" size={20} />
          </button>
          <button
            className={'icon-btn' + (editing ? ' icon-btn--active' : '')}
            onClick={() => (editing ? setEditing(false) : startEdit())}
            aria-label={editing ? 'Done editing' : 'Edit playlist'} aria-pressed={editing} title="Edit"
          >
            <Icon name="more" size={20} />
          </button>
        </div>

        {actionError && (
          <div role="alert" style={{ color: '#ffb4b4', fontSize: 13, marginBottom: 14 }}>
            {actionError.message || 'That action failed. Your playlist is unchanged.'}
          </div>
        )}

        {editing && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 520, marginBottom: 20 }}>
            <label className="label" htmlFor="pl-name">Playlist name</label>
            <input
              id="pl-name" className="editor__name" value={name}
              onChange={(e) => setName(e.target.value)} placeholder="Playlist name"
            />
            <label className="label" htmlFor="pl-desc">Description</label>
            <input
              id="pl-desc" className="editor__desc" value={description}
              onChange={(e) => setDescription(e.target.value)} placeholder="Add an optional description"
            />
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 4 }}>
              <button className="btn btn--accent" style={{ padding: '8px 18px' }} onClick={saveDetails} disabled={busy || !name.trim()}>
                Save details
              </button>
              {confirmingDelete ? (
                <>
                  <span style={{ color: 'var(--muted)', fontSize: 13 }}>Delete this playlist?</span>
                  <button className="btn btn--ghost" style={{ padding: '8px 16px', color: '#ffb4b4', background: 'rgba(255,80,80,0.12)' }} onClick={doDelete} disabled={busy}>
                    Delete
                  </button>
                  <button className="btn btn--ghost" style={{ padding: '8px 16px' }} onClick={() => setConfirmingDelete(false)} disabled={busy}>
                    Cancel
                  </button>
                </>
              ) : (
                <button className="btn btn--ghost" style={{ padding: '8px 16px', marginLeft: 'auto', color: '#ffb4b4' }} onClick={() => setConfirmingDelete(true)}>
                  Delete playlist
                </button>
              )}
            </div>
          </div>
        )}

        {items.length === 0 ? (
          <Empty title="No tracks yet" sub="Use “Add tracks” to build this playlist." />
        ) : (
          <>
            <div className="thead" style={{ gridTemplateColumns: editing ? '24px 1.6fr 1fr 120px' : '24px 1.6fr 1fr 52px' }}>
              <span>#</span><span>Title</span><span>Album</span><span style={{ textAlign: 'right' }}>{editing ? 'Edit' : '⏱'}</span>
            </div>
            <div className="tracklist">
              {items.map((it, i) => {
                const t = it.track;
                const active = current && current.id === t.id;
                return (
                  <div
                    key={it.playlistItemId} className={'track' + (active ? ' track--active' : '')}
                    style={{ gridTemplateColumns: editing ? '24px 1.6fr 1fr 120px' : '24px 1.6fr 1fr 52px' }}
                    onDoubleClick={() => !editing && playFrom(i)}
                  >
                    <button className="track__index" style={{ background: 'none' }} onClick={() => (active ? toggle() : playFrom(i))}
                      disabled={editing} aria-label={active && isPlaying ? `Pause ${t.name}` : `Play ${t.name}`}>
                      {active && isPlaying ? <Icon name="pause" size={13} style={{ color: 'var(--acc)' }} />
                        : active ? <Icon name="play" size={13} style={{ color: 'var(--acc)' }} />
                          : i + 1}
                    </button>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
                      <Art src={t.hasPrimaryImage ? imageUrl(t.albumId, { maxWidth: 80 }) : null} alt="" round={6} style={{ width: 38, height: 38, flexShrink: 0 }} />
                      <div style={{ minWidth: 0 }}>
                        <div className="track__title" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.name}</div>
                        <div className="track__sub">
                          <ArtistLink id={t.artistId} name={t.artistName} fallback="Unknown artist" className="link-sub" />
                        </div>
                      </div>
                    </div>
                    <span className="track__sub" style={{ alignSelf: 'center', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      <AlbumLink id={t.albumId} name={t.albumName} className="link-sub" />
                    </span>
                    {editing ? (
                      <span style={{ display: 'flex', gap: 4, justifyContent: 'flex-end', alignItems: 'center' }}>
                        <button className="icon-btn" onClick={() => move(i, -1)} disabled={busy || i === 0} aria-label={`Move ${t.name} up`} title="Move up"><Icon name="chevronUp" size={15} /></button>
                        <button className="icon-btn" onClick={() => move(i, 1)} disabled={busy || i === items.length - 1} aria-label={`Move ${t.name} down`} title="Move down"><Icon name="chevronDown" size={15} /></button>
                        <button className="icon-btn" onClick={() => removeEntry(it.playlistItemId)} disabled={busy} aria-label={`Remove ${t.name}`} title="Remove"><Icon name="x" size={15} /></button>
                      </span>
                    ) : (
                      <span className="track__meta" style={{ textAlign: 'right' }}>{fmtMs(t.durationMs)}</span>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}

        {pl.description && !editing && (
          <p style={{ color: 'var(--muted)', fontSize: 13, lineHeight: 1.55, marginTop: 22, maxWidth: 520 }}>{pl.description}</p>
        )}
      </div>
    </div>
  );
}
