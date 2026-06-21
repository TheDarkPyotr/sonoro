import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fakePlaylistDetail, apiError } from '../../test/fixtures.js';

vi.mock('../../api/playlists.js', () => ({
  playlists: {
    get: vi.fn(), update: vi.fn(), remove: vi.fn(),
    removeItems: vi.fn(), moveItem: vi.fn(), addItems: vi.fn(), list: vi.fn(), create: vi.fn(),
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
import Playlist from '../../pages/Playlist.jsx';

function renderPlaylist(id = 'p1') {
  installFakeAudio();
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
}

beforeEach(() => {
  vi.clearAllMocks();
  playlists.get.mockResolvedValue(fakePlaylistDetail());
});

async function enterEditMode() {
  fireEvent.click(await screen.findByRole('button', { name: 'Edit playlist' }));
}

describe('Playlist — edit & delete', () => {
  it('renames and re-describes the playlist', async () => {
    playlists.update.mockResolvedValue(null);
    renderPlaylist();
    await enterEditMode();

    fireEvent.change(screen.getByLabelText('Playlist name'), { target: { value: 'New Name' } });
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'new desc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save details' }));

    await waitFor(() => expect(playlists.update).toHaveBeenCalledWith('p1', { name: 'New Name', description: 'new desc' }));
  });

  it('removes a track in place without re-fetching the page', async () => {
    playlists.removeItems.mockResolvedValue(null);
    renderPlaylist();
    await enterEditMode();
    expect(playlists.get).toHaveBeenCalledTimes(1); // initial load only

    fireEvent.click(await screen.findByRole('button', { name: 'Remove Glass Harbour' }));
    await waitFor(() => expect(playlists.removeItems).toHaveBeenCalledWith('p1', ['pe1']));
    // The row disappears optimistically (no spinner / reload)…
    await waitFor(() => expect(screen.queryByText('Glass Harbour')).not.toBeInTheDocument());
    // …and the playlist is NOT re-fetched (transparent — no page refresh).
    expect(playlists.get).toHaveBeenCalledTimes(1);
  });

  it('reorders a track in place without re-fetching the page', async () => {
    playlists.moveItem.mockResolvedValue(null);
    renderPlaylist();
    await enterEditMode();

    // Move the second track ("Saltwater", pe2) up to index 0.
    fireEvent.click(await screen.findByRole('button', { name: 'Move Saltwater up' }));
    await waitFor(() => expect(playlists.moveItem).toHaveBeenCalledWith('p1', 'pe2', 0));
    expect(playlists.get).toHaveBeenCalledTimes(1); // no reload
  });

  it('deletes the playlist after confirmation', async () => {
    playlists.remove.mockResolvedValue(null);
    renderPlaylist();
    await enterEditMode();

    fireEvent.click(screen.getByRole('button', { name: 'Delete playlist' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(playlists.remove).toHaveBeenCalledWith('p1'));
    // navigates home after delete
    expect(await screen.findByText('home')).toBeInTheDocument();
  });

  it('shows an error and keeps state when an edit fails', async () => {
    playlists.update.mockRejectedValue(apiError('upstream_error', 'Update failed.'));
    renderPlaylist();
    await enterEditMode();

    fireEvent.change(screen.getByLabelText('Playlist name'), { target: { value: 'X' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save details' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Update failed.');
  });
});
