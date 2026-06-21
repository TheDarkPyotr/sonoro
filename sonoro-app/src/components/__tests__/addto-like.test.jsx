import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fakePlaylistSummary, apiError } from '../../test/fixtures.js';

vi.mock('../../api/playlists.js', () => ({
  playlists: { list: vi.fn(), addItems: vi.fn(), create: vi.fn() },
}));

import { playlists } from '../../api/playlists.js';
import { StoreProvider } from '../../store.jsx';
import AddToMenu from '../AddToMenu.jsx';

function renderMenu(onClose = vi.fn()) {
  render(<StoreProvider><AddToMenu trackId="t1" onClose={onClose} /></StoreProvider>);
  return onClose;
}

beforeEach(() => {
  vi.clearAllMocks();
  playlists.list.mockResolvedValue({ items: [fakePlaylistSummary({ id: 'p1', name: 'Late Nights' })] });
});

describe('AddToMenu', () => {
  it('adds the track to an existing playlist', async () => {
    playlists.addItems.mockResolvedValue(null);
    renderMenu();
    fireEvent.click(await screen.findByRole('button', { name: 'Add to Late Nights' }));
    await waitFor(() => expect(playlists.addItems).toHaveBeenCalledWith('p1', ['t1']));
    expect(await screen.findByText(/Added to Late Nights/)).toBeInTheDocument();
  });

  it('creates a new playlist containing the track', async () => {
    playlists.create.mockResolvedValue({ id: 'new' });
    renderMenu();
    fireEvent.click(await screen.findByRole('button', { name: /New playlist/ }));
    fireEvent.change(screen.getByLabelText('New playlist name'), { target: { value: 'Roadtrip' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(playlists.create).toHaveBeenCalledWith({ name: 'Roadtrip', trackIds: ['t1'] }));
  });

  it('shows an error and does not confirm when adding fails', async () => {
    playlists.addItems.mockRejectedValue(apiError('upstream_error', 'Add failed.'));
    renderMenu();
    fireEvent.click(await screen.findByRole('button', { name: 'Add to Late Nights' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Add failed.');
    expect(screen.queryByText(/Added to/)).not.toBeInTheDocument();
  });
});

// --- Like button on the player bar ---

const playerState = {
  current: { id: 't1', name: 'Glass Harbour', artistName: 'Vera Lune', albumId: 'al1', albumName: 'Slow Light', hasAlbumImage: false },
  isPlaying: false, positionSec: 0, durationSec: 198, volume: 0.8,
  shuffle: false, repeat: 'off', isFavorite: false,
  toggle: vi.fn(), next: vi.fn(), prev: vi.fn(), seek: vi.fn(), setVolume: vi.fn(),
  toggleQueue: vi.fn(), queueOpen: false, toggleShuffle: vi.fn(), cycleRepeat: vi.fn(),
  toggleFavorite: vi.fn(),
};
vi.mock('../../player.jsx', () => ({ usePlayer: () => playerState }));
vi.mock('../../api/library.js', () => ({ imageUrl: (id) => `/api/images/${id}` }));

import { MemoryRouter } from 'react-router-dom';
import PlayerBar from '../PlayerBar.jsx';

describe('PlayerBar like', () => {
  it('invokes toggleFavorite and reflects favorite state', () => {
    const { rerender } = render(<MemoryRouter><PlayerBar /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Add to favorites' }));
    expect(playerState.toggleFavorite).toHaveBeenCalled();

    playerState.isFavorite = true;
    rerender(<MemoryRouter><PlayerBar /></MemoryRouter>);
    expect(screen.getByRole('button', { name: 'Remove from favorites' })).toHaveAttribute('aria-pressed', 'true');
    playerState.isFavorite = false;
  });
});
