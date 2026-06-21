import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import TopBar from '../TopBar';
import { useSearch } from '../../hooks/useSearch';
import { usePlayer } from '../../player';

vi.mock('../../hooks/useSearch');
vi.mock('../../player');

describe('TopBar', () => {
    it('renders real results', async () => {
        useSearch.mockReturnValue({
            data: {
                artists: [{ id: 'a1', name: 'Artist 1', hasPrimaryImage: false }],
                albums: [{ id: 'al1', name: 'Album 1', artistName: 'Artist 1', hasPrimaryImage: false }],
                tracks: [{ id: 't1', name: 'Track 1', artistName: 'Artist 1', hasPrimaryImage: false }],
                playlists: [{ id: 'p1', name: 'Playlist 1', trackCount: 5, hasPrimaryImage: false }],
            },
            loading: false,
            error: null
        });
        usePlayer.mockReturnValue({ playTrack: vi.fn() });

        render(
            <MemoryRouter>
                <TopBar />
            </MemoryRouter>
        );

        // Open search
        fireEvent.click(screen.getByPlaceholderText('What do you want to play?'));
        fireEvent.change(screen.getByPlaceholderText('What do you want to play?'), { target: { value: 'test' } });

        await waitFor(() => {
            expect(screen.getByText('Songs')).toBeDefined();
            expect(screen.getByText('Track 1')).toBeDefined();
            expect(screen.getByText('Albums')).toBeDefined();
            expect(screen.getByText('Album 1')).toBeDefined();
            expect(screen.getByText('Artists')).toBeDefined();
            expect(screen.getAllByText('Artist 1').length).toBeGreaterThan(0);
            expect(screen.getByText('Playlists')).toBeDefined();
            expect(screen.getByText('Playlist 1')).toBeDefined();
        });
    });
});
