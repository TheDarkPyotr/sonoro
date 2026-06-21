import { useState } from 'react';
import Icon from './Icon.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { playlists } from '../api/playlists.js';
import { useStore } from '../store.jsx';

// "Add to playlist" popover (feature 005). Adds the given track to an existing playlist or a
// new one (reuses feature 004; targets playlists only, FR-016). Truthful writes: a failure
// shows a clear message and leaves state intact (FR-009). The parent positions/closes it.
export default function AddToMenu({ trackId, onClose }) {
  const { bumpPlaylists } = useStore();
  const { data, loading } = useAsync(() => playlists.list(), []);
  const items = data?.items || [];

  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState('');

  const finish = (msg) => { setDone(msg); bumpPlaylists(); };

  const addExisting = async (pl) => {
    setBusy(true); setError(null);
    try { await playlists.addItems(pl.id, [trackId]); finish(`Added to ${pl.name}`); }
    catch (e) { setError(e); } finally { setBusy(false); }
  };
  const createNew = async () => {
    const n = name.trim();
    if (!n) return;
    setBusy(true); setError(null);
    try { await playlists.create({ name: n, trackIds: [trackId] }); finish(`Created “${n}”`); }
    catch (e) { setError(e); } finally { setBusy(false); }
  };

  return (
    <div className="add-menu" role="menu" aria-label="Add to playlist" style={{ position: 'static', width: 248 }}>
      {done ? (
        <div role="status" style={{ padding: '12px 14px', fontSize: 13, color: 'var(--acc)' }}>{done}</div>
      ) : (
        <>
          {error && (
            <div role="alert" style={{ padding: '8px 14px', fontSize: 12.5, color: '#ffb4b4' }}>
              {error.message || "Couldn't add — try again."}
            </div>
          )}
          {creating ? (
            <div style={{ display: 'flex', gap: 8, padding: '8px 10px' }}>
              <input
                className="input" aria-label="New playlist name" autoFocus
                value={name} onChange={(e) => setName(e.target.value)} placeholder="Playlist name"
                onKeyDown={(e) => e.key === 'Enter' && createNew()}
                style={{ flex: 1, height: 34, padding: '0 10px', fontSize: 13 }}
              />
              <button className="btn btn--accent" style={{ padding: '6px 14px' }} onClick={createNew} disabled={busy || !name.trim()}>
                Create
              </button>
            </div>
          ) : (
            <>
              <button className="add-menu__item" onClick={() => setCreating(true)}>
                <Icon name="plus" size={16} style={{ color: 'var(--acc)' }} />
                <div><div className="add-menu__title">New playlist…</div></div>
              </button>
              {loading ? (
                <div style={{ padding: '8px 14px', fontSize: 13, color: 'var(--muted)' }}>Loading…</div>
              ) : items.length === 0 ? (
                <div style={{ padding: '8px 14px', fontSize: 13, color: 'var(--muted)' }}>No playlists yet.</div>
              ) : (
                items.map((pl) => (
                  <button key={pl.id} className="add-menu__item" onClick={() => addExisting(pl)} disabled={busy} aria-label={`Add to ${pl.name}`}>
                    <Icon name="list" size={16} style={{ color: 'var(--faint)' }} />
                    <div style={{ minWidth: 0 }}><div className="add-menu__title" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{pl.name}</div></div>
                  </button>
                ))
              )}
            </>
          )}
          <button className="add-menu__item" onClick={onClose} style={{ color: 'var(--muted)' }}>
            <Icon name="x" size={15} /><div><div className="add-menu__title">Close</div></div>
          </button>
        </>
      )}
    </div>
  );
}
