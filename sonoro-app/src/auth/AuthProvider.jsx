import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api, setUnauthorizedHandler } from '../api/client.js';

// Authentication context for the whole app. Holds the session the backend reports
// (user + verified server) and the actions that change it. The Jellyfin token never
// reaches here — it lives server-side behind the opaque session cookie.

const AuthContext = createContext(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within <AuthProvider>');
  return ctx;
}

export function AuthProvider({ children }) {
  // status: 'loading' until the initial session check resolves, then 'authed' | 'anon'.
  const [status, setStatus] = useState('loading');
  const [user, setUser] = useState(null);
  // The verified server stays as a hint across auth loss so sign-in can be pre-filled.
  const [server, setServer] = useState(null);

  const navigate = useNavigate();
  const location = useLocation();

  // Track the current route so a mid-use session loss can return here after re-auth.
  const locationRef = useRef(location);
  locationRef.current = location;
  const redirectRef = useRef(null);

  // Bootstrap: resume an existing session on app load (US2, FR-005).
  useEffect(() => {
    let cancelled = false;
    api
      .getSession()
      .then((session) => {
        if (cancelled) return;
        setUser(session.user);
        setServer(session.server);
        setStatus('authed');
      })
      .catch(() => {
        if (!cancelled) setStatus('anon');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Mid-use session loss (FR-006): remember where we were, drop auth, route to sign-in.
  // The server is retained as a hint so the form is pre-filled; the player store is left
  // untouched (Principle IV).
  useEffect(() => {
    setUnauthorizedHandler(() => {
      redirectRef.current = locationRef.current.pathname + locationRef.current.search;
      setUser(null);
      setStatus('anon');
      navigate(server ? '/login' : '/onboarding', { replace: true });
    });
    return () => setUnauthorizedHandler(null);
  }, [navigate, server]);

  /** Verify a server address; on success remember it and advance to sign-in. */
  const verifyServer = useCallback(async (address) => {
    const verified = await api.verifyServer(address);
    setServer(verified);
    return verified;
  }, []);

  /** Sign in to the verified server, then go to the remembered route (or Home). */
  const login = useCallback(
    async ({ username, password }) => {
      const session = await api.login({ address: server?.baseUrl, username, password });
      setUser(session.user);
      setServer(session.server);
      setStatus('authed');
      const dest = redirectRef.current || '/';
      redirectRef.current = null;
      navigate(dest, { replace: true });
      return session;
    },
    [navigate, server]
  );

  /** Sign out: revoke + tear down server-side, then clear local state (FR-007, SC-005). */
  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // Even if the backend call fails, drop local auth so the device retains nothing.
    }
    setUser(null);
    setServer(null);
    setStatus('anon');
    redirectRef.current = null;
    navigate('/onboarding', { replace: true });
  }, [navigate]);

  /** Connect to a different server (after sign-out) — back to a clean Onboarding. */
  const switchServer = useCallback(() => {
    setUser(null);
    setServer(null);
    setStatus('anon');
    redirectRef.current = null;
    navigate('/onboarding', { replace: true });
  }, [navigate]);

  const value = {
    status,
    user,
    server,
    isAuthenticated: status === 'authed',
    verifyServer,
    login,
    logout,
    switchServer,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
