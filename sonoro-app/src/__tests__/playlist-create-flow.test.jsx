import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';

vi.mock('../api/client.js', () => ({
  api: { getSession: vi.fn(), login: vi.fn(), logout: vi.fn(), verifyServer: vi.fn() },
  setUnauthorizedHandler: vi.fn(),
  messageForCode: (code, msg) => msg || code,
  ERROR_COPY: {},
}));
vi.mock('../api/library.js', () => ({
  library: {
    listAlbums: vi.fn().mockResolvedValue({ items: [], total: 0, offset: 0, limit: 24 }),
    listArtists: vi.fn().mockResolvedValue({ items: [], total: 0, offset: 0, limit: 24 }),
    getAlbum: vi.fn(),
    getArtist: vi.fn(),
    search: vi.fn().mockResolvedValue({ artists: [], albums: [], tracks: [] }),
  },
  imageUrl: (id) => `/api/images/${id}`,
}));
vi.mock('../api/playlists.js', () => ({
  playlists: {
    list: vi.fn().mockResolvedValue({ items: [], total: 0 }),
    get: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn(),
    addItems: vi.fn(), removeItems: vi.fn(), moveItem: vi.fn(),
  },
}));
vi.mock('../api/playback.js', () => ({ streamUrl: (id) => `/api/stream/${id}`, report: vi.fn() }));

import { api } from '../api/client.js';
import { installFakeAudio } from '../test/audio.js';
import App from '../App.jsx';
import { AuthProvider } from '../auth/AuthProvider.jsx';
import { PlayerProvider } from '../player.jsx';
import { StoreProvider } from '../store.jsx';

beforeEach(() => {
  vi.clearAllMocks();
  installFakeAudio();
  api.getSession.mockResolvedValue({
    user: { id: 'u-1', name: 'alex' },
    server: { baseUrl: 'http://media.home.lan', serverName: 'Home', serverId: 's', version: '10.10.0' },
  });
});

function renderApp() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <AuthProvider>
        <StoreProvider>
          <PlayerProvider>
            <App />
          </PlayerProvider>
        </StoreProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('Create-playlist flow (real "+" path)', () => {
  it('opens the editor from the sidebar + → Playlist', async () => {
    renderApp();
    // Shell is up.
    await screen.findByText('Sonoro');

    // Open the library "Create" menu.
    fireEvent.click(screen.getByTitle('Create'));
    const playlistBtn = await screen.findByText('Playlist');

    // A real browser fires mousedown → mouseup → click. The window-level click-outside
    // handler runs on mousedown; it must NOT close the popover when the press is inside the
    // menu, or the click that follows is lost and create never opens. Simulate the full
    // sequence so this regresses if the popover ever leaves the menuRef guard.
    fireEvent.mouseDown(playlistBtn);
    fireEvent.click(playlistBtn);

    // The editor should appear in place.
    expect(await screen.findByText('New playlist')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByLabelText('Search your library')).toBeInTheDocument(),
    );
  });
});
