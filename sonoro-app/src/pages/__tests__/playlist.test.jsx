import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fakePlaylistDetail, apiError } from '../../test/fixtures.js';

vi.mock('../../api/playlists.js', () => ({
  playlists: {
    get: vi.fn(), list: vi.fn(), create: vi.fn(), update: vi.fn(),
    remove: vi.fn(), addItems: vi.fn(), removeItems: vi.fn(), moveItem: vi.fn(),
  },
}));
vi.mock('../../api/library.js', () => ({
  imageUrl: (id) => `/api/images/${id}`,
  library: { getTrack: vi.fn().mockResolvedValue({ isFavorite: false }) },
}));
vi.mock('../../api/playback.js', () => ({ streamUrl: (id) => `/api/stream/${id}`, report: vi.fn() }));

import { playlists } from '../../api/playlists.js';
import { installFakeAudio } from '../../test/audio.js';
import { PlayerProvider } from '../../player.jsx';
import { StoreProvider } from '../../store.jsx';
import Playlist from '../Playlist.jsx';

function renderPlaylist(id = 'p1') {
  const audio = installFakeAudio();
  render(
    <MemoryRouter initialEntries={[`/playlist/${id}`]}>
      <StoreProvider>
        <PlayerProvider>
          <Routes>
            <Route path="/playlist/:id" element={<Playlist />} />
            <Route path="/" element={<div>home</div>} />
          </Routes>
        </PlayerProvider>
      </StoreProvider>
    </MemoryRouter>,
  );
  return audio;
}

beforeEach(() => vi.clearAllMocks());

describe('Playlist', () => {
  it('renders the playlist summary and ordered tracks', async () => {
    playlists.get.mockResolvedValue(fakePlaylistDetail());
    renderPlaylist();

    expect(await screen.findByRole('heading', { name: 'Late Nights' })).toBeInTheDocument();
    expect(screen.getByText('Glass Harbour')).toBeInTheDocument();
    expect(screen.getByText('Saltwater')).toBeInTheDocument();
    // owner + count summary
    expect(screen.getByText(/Made by alex/)).toBeInTheDocument();
    expect(screen.getByText(/2 songs/)).toBeInTheDocument();
  });

  it('plays the playlist from the first track', async () => {
    playlists.get.mockResolvedValue(fakePlaylistDetail());
    const audio = renderPlaylist();

    fireEvent.click(await screen.findByRole('button', { name: 'Play playlist' }));
    await waitFor(() => expect(audio.last.src).toBe('/api/stream/t1'));
  });

  it('plays a single track and queues the rest after it', async () => {
    playlists.get.mockResolvedValue(fakePlaylistDetail());
    const audio = renderPlaylist();

    fireEvent.click(await screen.findByRole('button', { name: 'Play Saltwater' }));
    await waitFor(() => expect(audio.last.src).toBe('/api/stream/t2'));
  });

  it('shows an empty state for a playlist with no tracks', async () => {
    playlists.get.mockResolvedValue(fakePlaylistDetail({ items: [], trackCount: 0, durationMs: 0 }));
    renderPlaylist();
    expect(await screen.findByText('No tracks yet')).toBeInTheDocument();
  });

  it('shows a not-found state for a missing playlist', async () => {
    playlists.get.mockRejectedValue(apiError('not_found'));
    renderPlaylist('ghost');
    expect(await screen.findByText('Playlist not found')).toBeInTheDocument();
  });

  it('shows a clear error (with retry) when loading fails', async () => {
    playlists.get.mockRejectedValue(apiError('server_unreachable'));
    renderPlaylist();
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
