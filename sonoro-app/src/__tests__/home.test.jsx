import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

// Isolate Home from the network + the audio-backed player.
vi.mock('../api/library.js', () => ({
  library: {
    listAlbums: vi.fn(),
    listArtists: vi.fn(),
    getAlbum: vi.fn(),
    getArtist: vi.fn(),
  },
  imageUrl: (id) => `/api/images/${id}`,
}));
vi.mock('../api/playlists.js', () => ({ playlists: { list: vi.fn() } }));
vi.mock('../player.jsx', () => ({ usePlayer: () => ({ playTracks: vi.fn() }) }));

import { library } from '../api/library.js';
import { playlists } from '../api/playlists.js';
import Home from '../pages/Home.jsx';

const page = (items) => ({ items, total: items.length, offset: 0, limit: 16 });
const album = (id) => ({ id, name: `Album ${id}`, artistName: 'Artist', hasPrimaryImage: false, isFavorite: false, year: 2020 });
const artist = (id) => ({ id, name: `Artist ${id}`, hasPrimaryImage: false, isFavorite: false });

const renderHome = () => render(<MemoryRouter><Home /></MemoryRouter>);

beforeEach(() => {
  playlists.list.mockResolvedValue({ items: [] });
});

describe('Home discovery', () => {
  it('renders all five distinct rows from real library data', async () => {
    // Distinct content per sort so the rows are genuinely different (FR-003, SC-001).
    library.listAlbums.mockImplementation(({ sort }) =>
      Promise.resolve(page([album(`${sort}-1`), album(`${sort}-2`), album(`${sort}-3`)])));
    library.listArtists.mockResolvedValue(page([artist('a1'), artist('a2')]));

    renderHome();

    expect(await screen.findByText('Most played')).toBeInTheDocument();
    expect(screen.getByText('Recommended artists')).toBeInTheDocument();
    expect(screen.getByText('Newly added releases')).toBeInTheDocument();
    expect(screen.getByText('Recently released')).toBeInTheDocument();
    expect(screen.getByText('Explore from your library')).toBeInTheDocument();
  });

  it('hides a row with no qualifying items (e.g. nothing played)', async () => {
    library.listAlbums.mockImplementation(({ sort }) =>
      Promise.resolve(sort === 'mostPlayed' ? page([]) : page([album(sort)])));
    library.listArtists.mockResolvedValue(page([artist('a1')]));

    renderHome();

    await screen.findByText('Explore from your library');
    expect(screen.queryByText('Most played')).toBeNull(); // FR-011
  });

  it('shows the empty-library experience when nothing is returned', async () => {
    library.listAlbums.mockResolvedValue(page([]));
    library.listArtists.mockResolvedValue(page([]));

    renderHome();

    expect(await screen.findByText(/Welcome to Sonoro/i)).toBeInTheDocument(); // FR-010 → HomeEmpty
  });

  it('derives the spotlight from the candidate pool', async () => {
    library.listAlbums.mockImplementation(({ sort }) => Promise.resolve(page([album(sort)])));
    library.listArtists.mockResolvedValue(page([artist('a1'), artist('a2'), artist('a3')]));

    const { container } = renderHome();

    await screen.findByText('Recommended artists');
    const title = container.querySelector('.spotlight__title');
    expect(title).not.toBeNull();
    expect(title.textContent).toMatch(/^Artist /); // picked from the artists pool (FR-004)
  });
});
