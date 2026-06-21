import { useEffect } from 'react';
import { render, screen, act, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { installFakeAudio } from '../test/audio.js';

vi.mock('../api/playback.js', () => ({
  streamUrl: (id) => `/api/stream/${id}`,
  report: vi.fn(),
}));

import { PlayerProvider, usePlayer } from '../player.jsx';
import QueueDrawer from '../components/QueueDrawer.jsx';

const TRACKS = [
  { id: 't1', name: 'Glass Harbour', artistName: 'Vera Lune', albumId: 'al1', albumName: 'Slow Light', durationMs: 180000 },
  { id: 't2', name: 'Undertow', artistName: 'Vera Lune', albumId: 'al1', albumName: 'Slow Light', durationMs: 200000 },
];

function Harness() {
  const p = usePlayer();
  return (
    <div>
      <div data-testid="current">{p.current ? p.current.name : 'none'}</div>
      <button onClick={() => p.playTracks(TRACKS, 0)}>play</button>
      <button onClick={() => p.jumpTo(1)}>jump</button>
    </div>
  );
}

describe('queue', () => {
  it('auto-advances to the next track when the current one ends', () => {
    const audio = installFakeAudio();
    render(<PlayerProvider><Harness /></PlayerProvider>);
    act(() => { fireEvent.click(screen.getByText('play')); });
    expect(screen.getByTestId('current').textContent).toBe('Glass Harbour');
    act(() => { audio.last.emit('ended'); });
    expect(screen.getByTestId('current').textContent).toBe('Undertow');
  });

  it('jumpTo plays the chosen queue track', () => {
    installFakeAudio();
    render(<PlayerProvider><Harness /></PlayerProvider>);
    act(() => { fireEvent.click(screen.getByText('play')); });
    act(() => { fireEvent.click(screen.getByText('jump')); });
    expect(screen.getByTestId('current').textContent).toBe('Undertow');
  });

  it('the queue drawer lists upcoming tracks in order', async () => {
    installFakeAudio();
    function Seed() {
      const { playTracks, setQueueOpen } = usePlayer();
      useEffect(() => { playTracks(TRACKS, 0); setQueueOpen(true); }, [playTracks, setQueueOpen]);
      return null;
    }
    render(
      <MemoryRouter>
        <PlayerProvider>
          <Seed />
          <QueueDrawer />
        </PlayerProvider>
      </MemoryRouter>,
    );
    // current shows in the now-playing showcase; t2 shows in "Up Next".
    expect(await screen.findByText('Undertow')).toBeInTheDocument();
  });
});
