import { render, screen, act, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { installFakeAudio } from '../test/audio.js';

vi.mock('../api/playback.js', () => ({
  streamUrl: (id) => `/api/stream/${id}`,
  report: vi.fn(),
}));

import { PlayerProvider, usePlayer } from '../player.jsx';

const TRACKS = [
  { id: 't1', name: 'A', artistName: 'X', durationMs: 180000 },
  { id: 't2', name: 'B', artistName: 'Y', durationMs: 200000 },
];

function Harness() {
  const p = usePlayer();
  return (
    <div>
      <div data-testid="current">{p.current ? p.current.name : 'none'}</div>
      <div data-testid="playing">{String(p.isPlaying)}</div>
      <div data-testid="pos">{Math.round(p.positionSec)}</div>
      <div data-testid="vol">{p.volume}</div>
      <button onClick={() => p.playTracks(TRACKS, 0)}>play</button>
      <button onClick={p.toggle}>toggle</button>
      <button onClick={() => p.seek(42)}>seek</button>
      <button onClick={() => p.setVolume(0.3)}>vol</button>
      <button onClick={p.next}>next</button>
      <button onClick={p.prev}>prev</button>
    </div>
  );
}

function setup() {
  const audio = installFakeAudio();
  render(<PlayerProvider><Harness /></PlayerProvider>);
  act(() => { fireEvent.click(screen.getByText('play')); });
  return audio;
}

beforeEach(() => vi.clearAllMocks());

describe('playback controls', () => {
  it('pause then resume toggles playing without losing the track', () => {
    const audio = setup();
    act(() => { fireEvent.click(screen.getByText('toggle')); }); // pause
    expect(audio.last.paused).toBe(true);
    expect(screen.getByTestId('playing').textContent).toBe('false');
    act(() => { fireEvent.click(screen.getByText('toggle')); }); // resume
    expect(audio.last.paused).toBe(false);
    expect(screen.getByTestId('current').textContent).toBe('A');
  });

  it('seek sets the audio position', () => {
    const audio = setup();
    act(() => { fireEvent.click(screen.getByText('seek')); });
    expect(audio.last.currentTime).toBe(42);
    expect(screen.getByTestId('pos').textContent).toBe('42');
  });

  it('volume change applies to audio and persists across tracks', () => {
    const audio = setup();
    act(() => { fireEvent.click(screen.getByText('vol')); });
    expect(audio.last.volume).toBe(0.3);
    expect(screen.getByTestId('vol').textContent).toBe('0.3');
    act(() => { fireEvent.click(screen.getByText('next')); }); // move to t2
    expect(screen.getByTestId('vol').textContent).toBe('0.3');
  });

  it('next and previous move between queued tracks', () => {
    setup();
    act(() => { fireEvent.click(screen.getByText('next')); });
    expect(screen.getByTestId('current').textContent).toBe('B');
    act(() => { fireEvent.click(screen.getByText('prev')); });
    expect(screen.getByTestId('current').textContent).toBe('A');
  });
});
