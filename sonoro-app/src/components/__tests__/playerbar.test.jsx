import { useEffect } from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { installFakeAudio } from '../../test/audio.js';

vi.mock('../../api/playback.js', () => ({
  streamUrl: (id) => `/api/stream/${id}`,
  report: vi.fn(),
}));

import { PlayerProvider, usePlayer } from '../../player.jsx';
import PlayerBar from '../PlayerBar.jsx';

const TRACK = { id: 't1', name: 'Glass Harbour', artistName: 'Vera Lune', albumId: 'al1', albumName: 'Slow Light', durationMs: 180000 };

function Seed() {
  const { playTracks } = usePlayer();
  useEffect(() => { playTracks([TRACK], 0); }, [playTracks]);
  return null;
}

describe('PlayerBar', () => {
  it('renders the current track metadata and times from player state', async () => {
    installFakeAudio();
    render(
      <MemoryRouter>
        <PlayerProvider>
          <Seed />
          <PlayerBar />
        </PlayerProvider>
      </MemoryRouter>,
    );
    expect(await screen.findByText('Glass Harbour')).toBeInTheDocument();
    expect(screen.getByText('Vera Lune')).toBeInTheDocument();
    expect(screen.getByText('0:00')).toBeInTheDocument();
    expect(screen.getByText('3:00')).toBeInTheDocument(); // 180000ms total
  });

  it('shows an idle hint when nothing is playing', () => {
    installFakeAudio();
    render(
      <MemoryRouter>
        <PlayerProvider>
          <PlayerBar />
        </PlayerProvider>
      </MemoryRouter>,
    );
    expect(screen.getByText(/Nothing playing/i)).toBeInTheDocument();
  });
});
