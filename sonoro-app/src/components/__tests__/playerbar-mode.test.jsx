import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

const playerState = {
  current: { id: 't1', name: 'Glass Harbour', artistName: 'Vera Lune', albumId: 'al1', albumName: 'Slow Light', hasAlbumImage: false },
  isPlaying: false, positionSec: 0, durationSec: 198, volume: 0.8,
  shuffle: false, repeat: 'off',
  toggle: vi.fn(), next: vi.fn(), prev: vi.fn(), seek: vi.fn(), setVolume: vi.fn(),
  toggleQueue: vi.fn(), queueOpen: false,
  toggleShuffle: vi.fn(), cycleRepeat: vi.fn(),
};

vi.mock('../../player.jsx', () => ({ usePlayer: () => playerState }));
vi.mock('../../api/library.js', () => ({ imageUrl: (id) => `/api/images/${id}` }));

import PlayerBar from '../PlayerBar.jsx';

function renderBar() {
  return render(<MemoryRouter><PlayerBar /></MemoryRouter>);
}

describe('PlayerBar shuffle & repeat', () => {
  it('invokes toggleShuffle and cycleRepeat', () => {
    renderBar();
    fireEvent.click(screen.getByRole('button', { name: 'Shuffle' }));
    expect(playerState.toggleShuffle).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Repeat off' }));
    expect(playerState.cycleRepeat).toHaveBeenCalled();
  });

  it('reflects active shuffle and repeat-one state', () => {
    playerState.shuffle = true;
    playerState.repeat = 'one';
    renderBar();
    expect(screen.getByRole('button', { name: 'Shuffle' })).toHaveAttribute('aria-pressed', 'true');
    // repeat label conveys the mode for screen readers
    expect(screen.getByRole('button', { name: 'Repeat one' })).toBeInTheDocument();
    playerState.shuffle = false;
    playerState.repeat = 'off';
  });
});
