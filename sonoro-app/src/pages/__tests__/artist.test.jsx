import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fakeArtistDetail, fakeAlbumSummary, apiError } from '../../test/fixtures.js';

vi.mock('../../api/library.js', () => ({
  library: {
    getArtist: vi.fn(),
    getAlbum: vi.fn(),
    listAlbums: vi.fn(),
    listArtists: vi.fn(),
    getArtistTopTracks: vi.fn(),
    getArtistSimilar: vi.fn(),
    getArtistAppearsOn: vi.fn(),
  },
  imageUrl: (id) => `/api/images/${id}`,
}));
vi.mock('../../player.jsx', () => ({
  usePlayer: () => ({
    playTracks: vi.fn(), toggleShuffle: vi.fn(), shuffle: false,
    current: null, isPlaying: false, toggle: vi.fn(),
  }),
}));
vi.mock('../../store.jsx', () => ({ useStore: () => ({ bumpFavorites: vi.fn() }) }));

import { library } from '../../api/library.js';
import Artist from '../Artist.jsx';

const empty = { items: [], total: 0, offset: 0, limit: 20 };

function renderArtist(id = 'ar1') {
  return render(
    <MemoryRouter initialEntries={[`/artist/${id}`]}>
      <Routes>
        <Route path="/artist/:id" element={<Artist />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  // Section sub-routes resolve empty by default so each row simply omits itself.
  library.getArtistTopTracks.mockResolvedValue(empty);
  library.getArtistSimilar.mockResolvedValue(empty);
  library.getArtistAppearsOn.mockResolvedValue(empty);
});

describe('Artist', () => {
  it('renders the discography with album links', async () => {
    library.getArtist.mockResolvedValue(
      fakeArtistDetail({ albums: [fakeAlbumSummary({ id: 'al9', name: 'Tidal', trackCount: 10 })] }),
    );
    renderArtist();

    expect(await screen.findByText('Tidal')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Tidal/ })).toHaveAttribute('href', '/album/al9');
  });

  it('omits the discography section for an artist with no releases', async () => {
    library.getArtist.mockResolvedValue(fakeArtistDetail({ albums: [] }));
    renderArtist();
    // The hero still renders; the Discography section is simply absent (graceful, FR-010).
    expect(await screen.findByRole('heading', { name: 'Vera Lune' })).toBeInTheDocument();
    expect(screen.queryByText('Discography')).toBeNull();
  });

  it('shows a not-found state for a missing artist', async () => {
    library.getArtist.mockRejectedValue(apiError('not_found'));
    renderArtist('ghost');
    expect(await screen.findByText('Artist not found')).toBeInTheDocument();
  });
});
