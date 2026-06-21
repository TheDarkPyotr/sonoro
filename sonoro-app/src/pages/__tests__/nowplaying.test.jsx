import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fakeLyrics } from '../../test/fixtures.js';

const playerState = {
  current: { id: 't1', name: 'Glass Harbour', artistName: 'Vera Lune', albumId: 'al1', albumName: 'Slow Light', hasAlbumImage: false },
  isPlaying: true, positionSec: 6, durationSec: 198, volume: 0.8,
  shuffle: false, repeat: 'off', isFavorite: false,
  toggle: vi.fn(), next: vi.fn(), prev: vi.fn(), seek: vi.fn(), setVolume: vi.fn(),
  toggleShuffle: vi.fn(), cycleRepeat: vi.fn(), toggleFavorite: vi.fn(),
};

vi.mock('../../player.jsx', () => ({ usePlayer: () => playerState }));
vi.mock('../../api/library.js', () => ({ imageUrl: (id) => `/api/images/${id}`, library: { getLyrics: vi.fn() } }));
vi.mock('../../components/AddToMenu.jsx', () => ({ default: () => <div>add-to-menu</div> }));
vi.mock('../../components/Visualizer.jsx', () => ({ default: () => <canvas data-testid="viz" /> }));

import { library } from '../../api/library.js';
import NowPlaying from '../NowPlaying.jsx';

function renderNP() {
  render(<MemoryRouter><NowPlaying /></MemoryRouter>);
}

beforeEach(() => {
  vi.clearAllMocks();
  library.getLyrics.mockResolvedValue(fakeLyrics());
  playerState.isFavorite = false;
});

describe('NowPlaying (reference layout)', () => {
  it('drives transport, like, and opens Add-to', () => {
    renderNP();
    fireEvent.click(screen.getByRole('button', { name: 'Shuffle' }));
    expect(playerState.toggleShuffle).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Add to favorites' }));
    expect(playerState.toggleFavorite).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Add to playlist' }));
    expect(screen.getByText('add-to-menu')).toBeInTheDocument();
  });

  it('shows lyrics (via the Lyrics chip) with the current line highlighted', async () => {
    renderNP();
    fireEvent.click(screen.getByRole('button', { name: 'Lyrics' }));
    // positionSec=6 → 6000ms → active line is the second (startMs 5000)
    const line = await screen.findByText('Second line');
    expect(line).toHaveStyle({ color: 'rgb(255, 255, 255)' });
  });

  it('shows an empty state when the track has no lyrics', async () => {
    library.getLyrics.mockResolvedValue({ synced: false, lines: [] });
    renderNP();
    fireEvent.click(screen.getByRole('button', { name: 'Lyrics' }));
    expect(await screen.findByText(/No lyrics available/)).toBeInTheDocument();
  });

  it('toggles the visualizer', () => {
    renderNP();
    fireEvent.click(screen.getByRole('button', { name: 'Visualizer' }));
    expect(screen.getByTestId('viz')).toBeInTheDocument();
  });
});
