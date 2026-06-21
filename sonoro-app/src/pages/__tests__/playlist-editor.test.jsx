import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useEffect } from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fakePlaylistTrack, fakeAlbumDetail, apiError } from '../../test/fixtures.js';

vi.mock('../../api/playlists.js', () => ({
  playlists: { create: vi.fn(), addItems: vi.fn() },
}));
vi.mock('../../api/library.js', () => ({
  library: { search: vi.fn(), getArtist: vi.fn(), getAlbum: vi.fn() },
  imageUrl: (id) => `/api/images/${id}`,
}));

import { playlists } from '../../api/playlists.js';
import { library } from '../../api/library.js';
import { StoreProvider, useStore } from '../../store.jsx';
import PlaylistEditor from '../PlaylistEditor.jsx';

function Opener({ mode, playlistId }) {
  const { openPlaylistEditor, openAddTracks, editor } = useStore();
  useEffect(() => {
    if (mode === 'create') openPlaylistEditor();
    else openAddTracks(playlistId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return editor.open ? <PlaylistEditor /> : null;
}

function renderEditor({ mode = 'create', playlistId = 'p1' } = {}) {
  return render(
    <MemoryRouter>
      <StoreProvider>
        <Opener mode={mode} playlistId={playlistId} />
      </StoreProvider>
    </MemoryRouter>,
  );
}

const search = (term) => fireEvent.change(screen.getByLabelText('Search your library'), { target: { value: term } });

beforeEach(() => {
  vi.clearAllMocks();
  library.search.mockResolvedValue({ artists: [], albums: [], tracks: [] });
});

describe('PlaylistEditor — unified search', () => {
  it('searches and adds a song to the draft', async () => {
    library.search.mockResolvedValue({ artists: [], albums: [], tracks: [fakePlaylistTrack()] });
    renderEditor();

    search('glass');
    fireEvent.click(await screen.findByRole('button', { name: 'Add Glass Harbour' }));
    expect(await screen.findByText(/1 song/)).toBeInTheDocument();
    await waitFor(() => expect(library.search).toHaveBeenCalledWith('glass', { limit: 20 }));
  });

  it('lists an added track under "Add tracks" and removes it there', async () => {
    library.search.mockResolvedValue({ artists: [], albums: [], tracks: [fakePlaylistTrack()] });
    renderEditor();

    search('glass');
    fireEvent.click(await screen.findByRole('button', { name: 'Add Glass Harbour' }));

    // The "Add tracks" section appears at the top with the chosen track.
    expect(await screen.findByRole('heading', { name: 'Add tracks' })).toBeInTheDocument();
    // It appears both in the selected list and in the (now ✓) search row.
    expect(screen.getAllByText('Glass Harbour').length).toBeGreaterThanOrEqual(2);

    // Removing it (×) empties the selection and hides the section.
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove Glass Harbour' })[0]);
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Add tracks' })).not.toBeInTheDocument());
  });

  it('drills into an album and adds a song from it', async () => {
    library.search.mockResolvedValue({
      artists: [], tracks: [],
      albums: [{ id: 'al1', name: 'Slow Light', artistName: 'Vera Lune', hasPrimaryImage: false }],
    });
    library.getAlbum.mockResolvedValue(fakeAlbumDetail());
    renderEditor();

    search('slow');
    fireEvent.click(await screen.findByRole('button', { name: 'Open album Slow Light' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Add Glass Harbour' }));
    expect(await screen.findByText(/1 song/)).toBeInTheDocument();
    await waitFor(() => expect(library.getAlbum).toHaveBeenCalledWith('al1'));
  });

  it('drills artist → album and adds the whole album', async () => {
    library.search.mockResolvedValue({
      albums: [], tracks: [],
      artists: [{ id: 'ar1', name: 'Vera Lune', hasPrimaryImage: false }],
    });
    library.getArtist.mockResolvedValue({
      id: 'ar1', name: 'Vera Lune',
      albums: [{ id: 'al1', name: 'Slow Light', artistName: 'Vera Lune', hasPrimaryImage: false }],
    });
    library.getAlbum.mockResolvedValue(fakeAlbumDetail());
    renderEditor();

    search('vera');
    fireEvent.click(await screen.findByRole('button', { name: 'Open artist Vera Lune' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Open album Slow Light' }));
    fireEvent.click(await screen.findByRole('button', { name: /Add all songs/ }));
    // fakeAlbumDetail has 2 tracks
    expect(await screen.findByText(/2 songs/)).toBeInTheDocument();
  });

  it('prevents saving an empty playlist', async () => {
    renderEditor();
    expect(await screen.findByRole('button', { name: 'Save playlist' })).toBeDisabled();
  });

  it('creates the playlist on save', async () => {
    library.search.mockResolvedValue({ artists: [], albums: [], tracks: [fakePlaylistTrack()] });
    playlists.create.mockResolvedValue({ id: 'new-pl' });
    renderEditor();

    search('glass');
    fireEvent.click(await screen.findByRole('button', { name: 'Add Glass Harbour' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Save playlist' }));
    await waitFor(() => expect(playlists.create).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'My Playlist', trackIds: ['t1'] }),
    ));
  });

  it('keeps the draft and shows an error when saving fails', async () => {
    library.search.mockResolvedValue({ artists: [], albums: [], tracks: [fakePlaylistTrack()] });
    playlists.create.mockRejectedValue(apiError('upstream_error', 'Save failed.'));
    renderEditor();

    search('glass');
    fireEvent.click(await screen.findByRole('button', { name: 'Add Glass Harbour' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Save playlist' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Save failed.');
    expect(screen.getByText(/1 song/)).toBeInTheDocument();
  });

  it('appends chosen tracks to an existing playlist (edit mode)', async () => {
    library.search.mockResolvedValue({ artists: [], albums: [], tracks: [fakePlaylistTrack()] });
    playlists.addItems.mockResolvedValue(null);
    renderEditor({ mode: 'edit', playlistId: 'p1' });

    search('glass');
    fireEvent.click(await screen.findByRole('button', { name: 'Add Glass Harbour' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Add to playlist' }));
    await waitFor(() => expect(playlists.addItems).toHaveBeenCalledWith('p1', ['t1']));
  });
});
