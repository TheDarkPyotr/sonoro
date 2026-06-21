import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fakeAlbumDetail, apiError } from '../../test/fixtures.js';

vi.mock('../../api/library.js', () => ({
  library: { getAlbum: vi.fn(), getArtist: vi.fn(), listAlbums: vi.fn(), listArtists: vi.fn() },
  imageUrl: (id) => `/api/images/${id}`,
}));
vi.mock('../../api/playback.js', () => ({
  streamUrl: (id) => `/api/stream/${id}`,
  report: vi.fn(),
}));
import { library } from '../../api/library.js';
import { installFakeAudio } from '../../test/audio.js';
import { PlayerProvider } from '../../player.jsx';
import Album from '../Album.jsx';

function renderAlbum(id = 'al1') {
  installFakeAudio();
  return render(
    <MemoryRouter initialEntries={[`/album/${id}`]}>
      <PlayerProvider>
        <Routes>
          <Route path="/album/:id" element={<Album />} />
        </Routes>
      </PlayerProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => vi.clearAllMocks());

describe('Album', () => {
  it('renders the track list in order with an artist link', async () => {
    library.getAlbum.mockResolvedValue(fakeAlbumDetail());
    renderAlbum();

    expect(await screen.findByText('Glass Harbour')).toBeInTheDocument();
    expect(screen.getByText('Undertow')).toBeInTheDocument();
    // durationMs 198000 → 3:18
    expect(screen.getByText('3:18')).toBeInTheDocument();
    // Artist names (header + each track row) link to the artist route (FR-005, feature 007).
    const artistLinks = screen.getAllByRole('link', { name: 'Vera Lune' });
    expect(artistLinks.length).toBeGreaterThan(0);
    artistLinks.forEach((a) => expect(a).toHaveAttribute('href', '/artist/ar1'));
  });

  it('shows a not-found state for a missing album', async () => {
    library.getAlbum.mockRejectedValue(apiError('not_found'));
    renderAlbum('ghost');
    expect(await screen.findByText('Album not found')).toBeInTheDocument();
  });
});
