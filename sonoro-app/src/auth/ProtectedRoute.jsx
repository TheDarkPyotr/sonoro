import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from './AuthProvider.jsx';

// Guards the authenticated app. While the initial session check is in flight we show a
// lightweight splash (never a blank screen — SC-003). Unauthenticated users are routed to
// sign-in when a server is known (pre-filled), otherwise to first-time onboarding (FR-008).

function AuthSplash() {
  return (
    <div
      className="onb"
      style={{ display: 'grid', placeItems: 'center', minHeight: '100vh' }}
      aria-busy="true"
      aria-live="polite"
    >
      <div className="eq" style={{ height: 40 }} aria-hidden="true">
        <i style={{ height: '60%' }} />
        <i style={{ height: '100%' }} />
        <i style={{ height: '40%' }} />
        <i style={{ height: '80%' }} />
        <i style={{ height: '55%' }} />
      </div>
      <span className="mono" style={{ marginTop: 16, color: 'var(--muted)', fontSize: 12 }}>
        Restoring your session…
      </span>
    </div>
  );
}

export default function ProtectedRoute() {
  const { status, server } = useAuth();

  if (status === 'loading') return <AuthSplash />;
  if (status === 'anon') return <Navigate to={server ? '/login' : '/onboarding'} replace />;
  return <Outlet />;
}
