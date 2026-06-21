import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

// Isolate the Artist page from the network and the audio-backed player.
vi.mock('../api/library.js', () => ({
  library: {
    getArtist: vi.fn(),
    getArtistTopTracks: vi.fn(),
    getArtistSimilar: vi.fn(),
    getArtistAppearsOn: vi.fn(),
    getAlbum: vi.fn(),
  },
  imageUrl: (id, o) => `/api/images/${id}${o?.type ? `?type=${o.type}` : ''}`,
}));
const playTracks = vi.fn();
vi.mock('../player.jsx', () => ({
  usePlayer: () => ({
    playTracks,
    toggleShuffle: vi.fn(),
    shuffle: false,
    current: null,
    isPlaying: false,
    toggle: vi.fn(),
  }),
}));
vi.mock('../store.jsx', () => ({ useStore: () => ({ bumpFavorites: vi.fn() }) }));
vi.mock('react-router-dom', async (orig) => ({ ...(await orig()), useParams: () => ({ id: 'ar1' }) }));

import { library } from '../api/library.js';
import Artist from '../pages/Artist.jsx';

const page = (items) => ({ items, total: items.length, offset: 0, limit: 20 });
const artistDetail = (over = {}) => ({
  id: 'ar1', name: 'Vera Lune', overview: null, hasPrimaryImage: true, hasBackdrop: false,
  isFavorite: false, genres: [], albums: [], ...over,
});

const renderArtist = () => render(<MemoryRouter><Artist /></MemoryRouter>);

beforeEach(() => {
  playTracks.mockClear();
  library.getArtistTopTracks.mockResolvedValue(page([]));
  library.getArtistSimilar.mockResolvedValue(page([]));
  library.getArtistAppearsOn.mockResolvedValue(page([]));
});

describe('Artist page', () => {
  it('lists Popular tracks, shows play count only when > 0, and plays in context on click', async () => {
    library.getArtist.mockResolvedValue(artistDetail());
    library.getArtistTopTracks.mockResolvedValue(page([
      { id: 't1', name: 'Most Played', artistName: 'Vera Lune', artistId: 'ar1', durationMs: 200000, playCount: 42 },
      { id: 't2', name: 'Never Played', artistName: 'Vera Lune', artistId: 'ar1', durationMs: 180000, playCount: 0 },
    ]));

    renderArtist();

    expect(await screen.findByText('Popular')).toBeInTheDocument();
    expect(screen.getByText('Most Played')).toBeInTheDocument();
    expect(screen.getByText('42 plays')).toBeInTheDocument(); // SC-002 / FR-003
    expect(screen.queryByText('0 plays')).toBeNull();        // never show a fabricated 0

    fireEvent.click(screen.getByLabelText('Play Most Played'));
    expect(playTracks).toHaveBeenCalledWith(expect.arrayContaining([
      expect.objectContaining({ id: 't1' }), expect.objectContaining({ id: 't2' }),
    ]), 0); // FR-004: list becomes the queue
  });

  it('shows 5 popular tracks initially and reveals more via Show more / Show less', async () => {
    library.getArtist.mockResolvedValue(artistDetail());
    const tracks = Array.from({ length: 8 }, (_, i) => ({
      id: `t${i + 1}`, name: `Track ${i + 1}`, artistName: 'Vera Lune', artistId: 'ar1', durationMs: 180000, playCount: 8 - i,
    }));
    library.getArtistTopTracks.mockResolvedValue(page(tracks));

    renderArtist();

    await screen.findByText('Popular');
    // Only the first 5 rows are visible initially.
    expect(screen.getByText('Track 5')).toBeInTheDocument();
    expect(screen.queryByText('Track 6')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Show more' }));
    expect(screen.getByText('Track 8')).toBeInTheDocument(); // all 8 now shown

    // Collapses back to the initial 5.
    fireEvent.click(screen.getByRole('button', { name: 'Show less' }));
    expect(screen.queryByText('Track 6')).toBeNull();
  });

  it('partitions the discography into Albums vs Singles & EPs tabs', async () => {
    library.getArtist.mockResolvedValue(artistDetail({
      albums: [
        { id: 'al1', name: 'Full Album', artistName: 'Vera Lune', hasPrimaryImage: false, isFavorite: false, year: 2024, trackCount: 11 },
        { id: 'al2', name: 'Tiny Single', artistName: 'Vera Lune', hasPrimaryImage: false, isFavorite: false, year: 2023, trackCount: 1 },
      ],
    }));

    renderArtist();

    await screen.findByText('Discography');
    // Albums tab is active by default.
    expect(screen.getByText('Full Album')).toBeInTheDocument();
    expect(screen.queryByText('Tiny Single')).toBeNull();
    // Switch to Singles & EPs.
    fireEvent.click(screen.getByText('Singles & EPs'));
    expect(screen.getByText('Tiny Single')).toBeInTheDocument();
    expect(screen.queryByText('Full Album')).toBeNull(); // FR-006
  });

  it('degrades gracefully for a sparse artist: no Popular/About/related rows, no error', async () => {
    library.getArtist.mockResolvedValue(artistDetail()); // no albums, no bio, no genres
    // sections all resolve empty (beforeEach)

    renderArtist();

    expect(await screen.findByRole('heading', { name: 'Vera Lune' })).toBeInTheDocument();
    expect(screen.queryByText('Popular')).toBeNull();
    expect(screen.queryByText('Discography')).toBeNull();
    expect(screen.queryByText('About')).toBeNull();
    expect(screen.queryByText('Fans also like')).toBeNull();
    expect(screen.queryByText('Appears On')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull(); // SC-004: no error state
    // Play/Shuffle disabled when nothing is playable (FR-002).
    expect(screen.getByLabelText('Play Vera Lune')).toBeDisabled();
  });

  it('renders related rows when the server provides them', async () => {
    library.getArtist.mockResolvedValue(artistDetail());
    library.getArtistSimilar.mockResolvedValue(page([{ id: 'ar2', name: 'Kindred Echo', hasPrimaryImage: false, isFavorite: false }]));
    library.getArtistAppearsOn.mockResolvedValue(page([{ id: 'al9', name: 'Various Stars', artistName: 'Various', hasPrimaryImage: false, isFavorite: false, year: 2022 }]));

    renderArtist();

    expect(await screen.findByText('Fans also like')).toBeInTheDocument(); // FR-007
    expect(screen.getByText('Kindred Echo')).toBeInTheDocument();
    expect(screen.getByText('Appears On')).toBeInTheDocument();            // FR-008
    expect(screen.getByText('Various Stars')).toBeInTheDocument();
  });
});
