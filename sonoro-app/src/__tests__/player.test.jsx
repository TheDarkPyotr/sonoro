import { render, screen, act, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { installFakeAudio } from '../test/audio.js';

vi.mock('../api/playback.js', () => ({
  streamUrl: (id) => `/api/stream/${id}`,
  report: vi.fn(),
}));

import { PlayerProvider, usePlayer } from '../player.jsx';

const TRACKS = [
  { id: 't1', name: 'Glass Harbour', artistName: 'Vera Lune', albumId: 'al1', albumName: 'Slow Light', durationMs: 180000 },
  { id: 't2', name: 'Undertow', artistName: 'Vera Lune', albumId: 'al1', albumName: 'Slow Light', durationMs: 200000 },
];

function Harness({ tracks = TRACKS, startIndex = 0 }) {
  const p = usePlayer();
  return (
    <div>
      <div data-testid="status">{p.status}</div>
      <div data-testid="current">{p.current ? p.current.name : 'none'}</div>
      <div data-testid="playing">{String(p.isPlaying)}</div>
      <button onClick={() => p.playTracks(tracks, startIndex)}>play</button>
      <button onClick={p.next}>next</button>
    </div>
  );
}

function setup(props) {
  const audio = installFakeAudio();
  render(<PlayerProvider><Harness {...props} /></PlayerProvider>);
  return audio;
}

beforeEach(() => vi.clearAllMocks());

describe('player engine', () => {
  it('plays a track and exposes its now-playing metadata', () => {
    const audio = setup();
    act(() => { fireEvent.click(screen.getByText('play')); });
    // src-effect called fake.play() → emitted 'play'
    expect(screen.getByTestId('current').textContent).toBe('Glass Harbour');
    expect(screen.getByTestId('playing').textContent).toBe('true');
    expect(screen.getByTestId('status').textContent).toBe('playing');
    expect(audio.last.src).toBe('/api/stream/t1');
  });

  it('returns to idle when the last track ends with nothing queued', () => {
    const audio = setup({ tracks: [TRACKS[0]] });
    act(() => { fireEvent.click(screen.getByText('play')); });
    act(() => { audio.last.emit('ended'); });
    expect(screen.getByTestId('current').textContent).toBe('Glass Harbour'); // queue retained
    expect(screen.getByTestId('status').textContent).toBe('idle');
    expect(screen.getByTestId('playing').textContent).toBe('false');
  });

  it('surfaces an error state when audio fails', () => {
    const audio = setup({ tracks: [TRACKS[0]] });
    act(() => { fireEvent.click(screen.getByText('play')); });
    act(() => { audio.last.emit('error'); });
    expect(screen.getByTestId('status').textContent).toBe('error');
  });
});
