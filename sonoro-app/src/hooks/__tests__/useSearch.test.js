import { renderHook, waitFor, act } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { useSearch } from '../useSearch';
import { library } from '../../api/library';

vi.mock('../../api/library', () => ({
  library: {
    search: vi.fn(),
  },
}));

describe('useSearch', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  it('does not fetch for queries shorter than 2 chars', async () => {
    renderHook(() => useSearch('a'));
    
    vi.runAllTimers();
    
    expect(library.search).not.toHaveBeenCalled();
  });

  it('fetches after debounce (250ms)', async () => {
    library.search.mockResolvedValue({ artists: [], albums: [], tracks: [], playlists: [] });
    
    const { result } = renderHook(() => useSearch('ab'));
    
    expect(result.current.loading).toBe(true);
    
    await act(async () => {
        vi.advanceTimersByTime(250);
        await Promise.resolve();
    });
    
    expect(library.search).toHaveBeenCalledWith('ab', { limit: undefined });
    expect(result.current.loading).toBe(false);
    expect(result.current.data).toEqual({ artists: [], albums: [], tracks: [], playlists: [] });
  });

  it('discards stale results', async () => {
    // Mock two calls, the first slower than the second
    library.search.mockImplementation((q) => 
        new Promise(resolve => setTimeout(() => resolve({ q }), q === 'ab' ? 100 : 10))
    );
    
    const { result, rerender } = renderHook(({ q }) => useSearch(q, { limit: 10 }), { initialProps: { q: 'ab' } });
    
    // Advance for 'ab'
    await act(async () => {
        vi.advanceTimersByTime(250);
        // The search promise takes 100ms
        await Promise.resolve();
        vi.advanceTimersByTime(100);
        await Promise.resolve();
    });
    
    // Trigger second search 'abc'
    rerender({ q: 'abc' });
    await act(async () => {
        vi.advanceTimersByTime(250);
        // The search promise takes 10ms
        await Promise.resolve();
        vi.advanceTimersByTime(10);
        await Promise.resolve();
    });
    
    expect(result.current.data).toEqual({ q: 'abc' });
    expect(library.search).toHaveBeenCalledTimes(2);
  });
});
