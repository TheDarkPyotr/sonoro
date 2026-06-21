import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import Search from '../Search';
import { useSearch } from '../../hooks/useSearch';

vi.mock('../../hooks/useSearch');
vi.mock('../../player', () => ({
    usePlayer: vi.fn(() => ({ current: {}, isPlaying: false, playTrack: vi.fn(), toggle: vi.fn() }))
}));
vi.mock('../../api/library', () => ({
  imageUrl: vi.fn(id => `/api/images/${id}`)
}));

describe('Search', () => {
    it('renders search results with top result and tabs', async () => {
        useSearch.mockReturnValue({
            data: {
                artists: [{ id: 'a1', name: 'Artist 1', hasPrimaryImage: false }],
                albums: [{ id: 'al1', name: 'Album 1', artistName: 'Artist 1', hasPrimaryImage: false }],
                tracks: [{ id: 't1', name: 'Track 1', artistName: 'Artist 1', durationMs: 180000, hasPrimaryImage: false }],
                playlists: [{ id: 'p1', name: 'Playlist 1', trackCount: 5, hasPrimaryImage: false }],
            },
            loading: false,
            error: null
        });

        render(
            <MemoryRouter initialEntries={['/search?q=test']}>
                <Search />
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText('Top result')).toBeDefined();
            expect(screen.getAllByText('Artist 1').length).toBeGreaterThan(0);
            // Use more specific selectors for 'Songs' (tab button vs label)
            expect(screen.getByRole('button', { name: 'Songs' })).toBeDefined();
            expect(screen.getByText('Track 1')).toBeDefined();
            expect(screen.getByText('Album 1')).toBeDefined();
            expect(screen.getByText('Playlist 1')).toBeDefined();
        });
    });
});
