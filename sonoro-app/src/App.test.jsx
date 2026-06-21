import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';

// `/` is now gated by the auth session check, so the shell only renders once an
// authenticated session resolves. Mock the backend client to supply one.
vi.mock('./api/client.js', () => ({
  api: { getSession: vi.fn(), login: vi.fn(), logout: vi.fn(), verifyServer: vi.fn() },
  setUnauthorizedHandler: vi.fn(),
  messageForCode: (code, msg) => msg || code,
  ERROR_COPY: {},
}));
// Home now reads the real library; supply a tiny one so the shell renders its content.
vi.mock('./api/library.js', () => ({
  library: {
    listAlbums: vi.fn().mockResolvedValue({ items: [{ id: 'al1', name: 'Slow Light', artistId: 'ar1', artistName: 'Vera Lune', year: 2025, hasPrimaryImage: false }], total: 1, offset: 0, limit: 24 }),
    listArtists: vi.fn().mockResolvedValue({ items: [{ id: 'ar1', name: 'Vera Lune', hasPrimaryImage: false }], total: 1, offset: 0, limit: 24 }),
    getAlbum: vi.fn(),
    getArtist: vi.fn(),
  },
  imageUrl: (id) => `/api/images/${id}`,
}));
import { api } from './api/client.js';
import App from './App.jsx';
import { AuthProvider } from './auth/AuthProvider.jsx';
import { PlayerProvider } from './player.jsx';
import { StoreProvider } from './store.jsx';

beforeEach(() => {
  vi.clearAllMocks();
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

describe('App', () => {
  it('renders the main shell when authenticated', async () => {
    api.getSession.mockResolvedValue({
      user: { id: 'u-1', name: 'alex' },
      server: { baseUrl: 'http://media.home.lan', serverName: 'Home', serverId: 's', version: '10.10.0' },
    });

    const { container } = renderApp();

    expect(await screen.findByText('Sonoro')).toBeInTheDocument();
    expect(container.querySelector('.app-shell')).toBeInTheDocument();
  });
});
