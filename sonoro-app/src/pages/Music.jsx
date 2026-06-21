import { useState } from 'react';
import { library } from '../api/library.js';
import { useAsync } from '../hooks/useAsync.js';
import { AlbumCard, ArtistCard } from '../components/MediaCard.jsx';
import { Loading, ErrorState, Empty } from '../components/AsyncState.jsx';

const PAGE = 100;

// Library browse: the user's real albums and artists from Jellyfin (FR-001, FR-002,
// US1). Albums load incrementally so large libraries stay responsive (FR-013, SC-006).
export default function Music() {
  const first = useAsync(
    () =>
      Promise.all([library.listAlbums({ limit: PAGE }), library.listArtists({ limit: PAGE })]).then(
        ([albums, artists]) => ({ albums, artists }),
      ),
    [],
  );

  // Additional album pages appended on demand.
  const [extra, setExtra] = useState([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState(null);

  if (first.loading) return <Loading label="Loading your library…" />;
  if (first.error) return <ErrorState error={first.error} onRetry={first.retry} />;

  const { albums, artists } = first.data;
  const albumItems = [...albums.items, ...extra];
  const hasMore = albumItems.length < albums.total;

  if (albums.total === 0 && artists.total === 0) {
    return (
      <div className="page">
        <Empty title="No music yet" sub="When your Jellyfin server has music, your albums and artists will appear here." />
      </div>
    );
  }

  const loadMore = async () => {
    setLoadingMore(true);
    setMoreError(null);
    try {
      const next = await library.listAlbums({ limit: PAGE, offset: albumItems.length });
      setExtra((e) => [...e, ...next.items]);
    } catch (err) {
      setMoreError(err);
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <div className="page">
      <div style={{ marginBottom: 18 }}>
        <h1 className="page__title">Your library</h1>
        <div style={{ color: 'var(--muted)', fontSize: 13 }}>
          {albums.total} albums · {artists.total} artists
        </div>
      </div>

      {albums.total > 0 && (
        <>
          <div className="section-head"><h2 className="section-title">Albums</h2></div>
          <div className="grid grid--4">
            {albumItems.map((a) => <AlbumCard key={a.id} album={a} />)}
          </div>
          {hasMore && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, margin: '22px 0' }}>
              <button className="btn btn--ghost" style={{ padding: '10px 22px' }} onClick={loadMore} disabled={loadingMore}>
                {loadingMore ? 'Loading…' : 'Show more albums'}
              </button>
              {moreError && <ErrorState error={moreError} onRetry={loadMore} />}
            </div>
          )}
        </>
      )}

      {artists.total > 0 && (
        <>
          <div className="section-head" style={{ marginTop: 28 }}><h2 className="section-title">Artists</h2></div>
          <div className="grid grid--4">
            {artists.items.map((a) => <ArtistCard key={a.id} artist={a} />)}
          </div>
        </>
      )}
    </div>
  );
}
