import { render, act } from '@testing-library/react';
import { describe, expect, it, beforeEach } from 'vitest';
import { vi } from 'vitest';

vi.mock('../api/playback.js', () => ({ streamUrl: (id) => `/api/stream/${id}`, report: vi.fn() }));

import { installFakeAudio } from '../test/audio.js';
import { PlayerProvider, usePlayer } from '../player.jsx';

// Capture the live player context so tests can drive intent and read state.
let player;
function Probe() { player = usePlayer(); return null; }

function setup() {
  const audio = installFakeAudio();
  render(<PlayerProvider><Probe /></PlayerProvider>);
  return audio;
}

const tracks = (n) => Array.from({ length: n }, (_, i) => ({ id: `t${i + 1}`, name: `Track ${i + 1}`, durationMs: 1000 }));

beforeEach(() => { player = null; });

describe('player shuffle', () => {
  it('shuffle produces a permutation of all tracks with the current track first', () => {
    setup();
    act(() => player.playTracks(tracks(6), 0));
    act(() => player.toggleShuffle());
    expect(player.shuffle).toBe(true);
    const ids = player.queue.map((t) => t.id);
    expect(ids).toHaveLength(6);
    expect(new Set(ids).size).toBe(6); // all unique, none lost
    expect(player.queue[player.index].id).toBe('t1'); // current pinned
  });

  it('turning shuffle off restores natural order from the current track', () => {
    setup();
    act(() => player.playTracks(tracks(6), 0));
    act(() => player.toggleShuffle());
    act(() => player.toggleShuffle());
    expect(player.shuffle).toBe(false);
    expect(player.queue.map((t) => t.id)).toEqual(['t1', 't2', 't3', 't4', 't5', 't6']);
  });
});

describe('player repeat', () => {
  it('cycles off → all → one → off', () => {
    setup();
    expect(player.repeat).toBe('off');
    act(() => player.cycleRepeat());
    expect(player.repeat).toBe('all');
    act(() => player.cycleRepeat());
    expect(player.repeat).toBe('one');
    act(() => player.cycleRepeat());
    expect(player.repeat).toBe('off');
  });

  it('repeat off stops cleanly at the end of the queue', () => {
    const audio = setup();
    act(() => player.playTracks(tracks(2), 1)); // start on the last track
    act(() => audio.last.emit('ended'));
    expect(player.isPlaying).toBe(false);
    expect(player.index).toBe(1); // did not wrap
  });

  it('repeat all wraps to the first track at the end', () => {
    const audio = setup();
    act(() => player.playTracks(tracks(2), 1));
    act(() => player.cycleRepeat()); // → all
    act(() => audio.last.emit('ended'));
    expect(player.index).toBe(0); // wrapped
  });

  it('repeat one replays the current track at end without changing index', () => {
    const audio = setup();
    act(() => player.playTracks(tracks(3), 0));
    act(() => { player.cycleRepeat(); player.cycleRepeat(); }); // → one
    act(() => audio.last.emit('ended'));
    expect(player.index).toBe(0); // same track replays
  });

  it('explicit next still moves under repeat-one (never stuck)', () => {
    setup();
    act(() => player.playTracks(tracks(3), 0));
    act(() => { player.cycleRepeat(); player.cycleRepeat(); }); // → one
    act(() => player.next());
    expect(player.index).toBe(1);
  });
});
