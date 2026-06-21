import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fakeAlbumSummary, fakeArtistSummary, page, apiError } from '../../test/fixtures.js';

vi.mock('../../api/library.js', () => ({
  library: { listAlbums: vi.fn(), listArtists: vi.fn(), getAlbum: vi.fn(), getArtist: vi.fn() },
  imageUrl: (id) => `/api/images/${id}`,
}));
// Home (feature 007) fetches playlists for quick tiles and uses the shared player for its
// card/spotlight play actions — isolate both from the network and the audio element.
vi.mock('../../api/playlists.js', () => ({ playlists: { list: vi.fn() } }));
vi.mock('../../player.jsx', () => ({ usePlayer: () => ({ playTracks: vi.fn() }) }));
import { library } from '../../api/library.js';
import { playlists } from '../../api/playlists.js';
import Home from '../Home.jsx';
import Music from '../Music.jsx';

const renderAt = (ui) => render(<MemoryRouter>{ui}</MemoryRouter>);

beforeEach(() => {
  vi.clearAllMocks();
  playlists.list.mockResolvedValue({ items: [] });
});

describe('Home', () => {
  it('renders real albums and artists from the library', async () => {
    library.listAlbums.mockResolvedValue(page([fakeAlbumSummary({ name: 'Slow Light' })], 1));
    library.listArtists.mockResolvedValue(page([fakeArtistSummary({ name: 'Vera Lune' })], 1));
    renderAt(<Home />);
    // 'Slow Light' appears across the album-backed rows; 'Vera Lune' in the spotlight + artists row.
    expect((await screen.findAllByText('Slow Light')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Vera Lune').length).toBeGreaterThan(0);
  });

  it('shows an error state with retry when the library fails to load', async () => {
    library.listAlbums.mockRejectedValue(apiError('upstream_error', 'boom'));
    library.listArtists.mockRejectedValue(apiError('upstream_error', 'boom'));
    renderAt(<Home />);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
  });
});

describe('Music', () => {
  it('lists albums and artists with counts', async () => {
    library.listAlbums.mockResolvedValue(page([fakeAlbumSummary({ name: 'Slow Light' })], 1));
    library.listArtists.mockResolvedValue(page([fakeArtistSummary({ name: 'Vera Lune' })], 1));
    renderAt(<Music />);
    expect(await screen.findByText('Slow Light')).toBeInTheDocument();
    expect(screen.getByText(/1 albums · 1 artists/)).toBeInTheDocument();
  });

  it('shows the empty state when the library has no music', async () => {
    library.listAlbums.mockResolvedValue(page([], 0));
    library.listArtists.mockResolvedValue(page([], 0));
    renderAt(<Music />);
    expect(await screen.findByText('No music yet')).toBeInTheDocument();
  });

  it('shows an error state with retry on load failure', async () => {
    library.listAlbums.mockRejectedValue(apiError('network_error', 'offline'));
    library.listArtists.mockRejectedValue(apiError('network_error', 'offline'));
    renderAt(<Music />);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    await waitFor(() => expect(library.listAlbums).toHaveBeenCalledTimes(2));
  });
});
