import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider, useAuth } from '../AuthProvider.jsx';
import ProtectedRoute from '../ProtectedRoute.jsx';

// Mock the backend client so tests drive auth state without real network calls.
vi.mock('../../api/client.js', () => ({
  api: {
    getSession: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
    verifyServer: vi.fn(),
  },
  setUnauthorizedHandler: vi.fn(),
}));
import { api } from '../../api/client.js';

const USER = { id: 'u-1', name: 'alex' };
const SERVER = { baseUrl: 'http://media.home.lan', serverName: 'Home', serverId: 's', version: '10.10.0' };

// A probe that surfaces auth state and exposes the actions as buttons.
function Probe({ label }) {
  const { status, login, logout } = useAuth();
  return (
    <div>
      {label}
      <span data-testid="status">{status}</span>
      <button onClick={() => login({ username: 'a', password: 'b' }).catch(() => {})}>do-login</button>
      <button onClick={() => logout()}>do-logout</button>
    </div>
  );
}

function renderApp(initialEntry) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AuthProvider>
        <Routes>
          <Route path="/onboarding" element={<div>Onboarding Screen</div>} />
          <Route path="/login" element={<Probe label="Login Screen" />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/" element={<Probe label="Home Protected" />} />
          </Route>
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('AuthProvider + ProtectedRoute', () => {
  it('shows a splash while the initial session check is in flight', () => {
    api.getSession.mockReturnValue(new Promise(() => {})); // never resolves
    renderApp('/');
    expect(screen.getByText(/restoring your session/i)).toBeInTheDocument();
  });

  it('renders protected content when a session resumes (US2)', async () => {
    api.getSession.mockResolvedValue({ user: USER, server: SERVER });
    renderApp('/');
    expect(await screen.findByText('Home Protected')).toBeInTheDocument();
  });

  it('redirects to onboarding when unauthenticated with no known server (FR-008)', async () => {
    api.getSession.mockRejectedValue(new Error('no_session'));
    renderApp('/');
    expect(await screen.findByText('Onboarding Screen')).toBeInTheDocument();
  });

  it('authenticates on login and routes to the protected app (US1)', async () => {
    api.getSession.mockRejectedValue(new Error('no_session'));
    api.login.mockResolvedValue({ user: USER, server: SERVER });
    renderApp('/login');

    expect(await screen.findByText('Login Screen')).toBeInTheDocument();
    fireEvent.click(screen.getByText('do-login'));

    expect(await screen.findByText('Home Protected')).toBeInTheDocument();
    expect(api.login).toHaveBeenCalledWith(expect.objectContaining({ username: 'a', password: 'b' }));
  });

  it('signs out and returns to the connect flow (US3)', async () => {
    api.getSession.mockResolvedValue({ user: USER, server: SERVER });
    api.logout.mockResolvedValue(null);
    renderApp('/');

    expect(await screen.findByText('Home Protected')).toBeInTheDocument();
    fireEvent.click(screen.getByText('do-logout'));

    expect(await screen.findByText('Onboarding Screen')).toBeInTheDocument();
    expect(api.logout).toHaveBeenCalled();
  });
});
