import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Logo } from '../components/Cover.jsx';
import Icon from '../components/Icon.jsx';
import { usePexelsImage } from '../pexels.js';
import { useAuth } from '../auth/AuthProvider.jsx';

const inp = { flex: 1, minWidth: 0, background: 'none', border: 'none', outline: 'none', color: 'var(--text)', fontSize: 15 };
const errStyle = { color: '#ff6b6b', fontSize: 13, margin: '0 0 18px', lineHeight: 1.4 };

export default function Login() {
  const { server, login, switchServer } = useAuth();
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const bg = usePexelsImage('vinyl', 'login', 'large2x') || '/img/vinyl.jpg';

  // No verified server in context → restart at onboarding (e.g. deep-link to /login).
  if (!server) return <Navigate to="/onboarding" replace />;

  const host = (() => {
    try {
      return new URL(server.baseUrl).host;
    } catch {
      return server.baseUrl;
    }
  })();

  async function onSubmit(e) {
    e.preventDefault();
    if (busy) return;
    if (!user.trim() || !pass) {
      setError('Enter your username and password.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      // On success AuthProvider routes onward (to the remembered route or Home).
      await login({ username: user.trim(), password: pass });
    } catch (err) {
      // Invalid credentials etc. — keep the connected server on the form (FR-009).
      setError(err.message || 'Sign in failed. Please try again.');
      setBusy(false);
    }
  }

  return (
    <div className="onb">
      {/* brand panel */}
      <div className="onb__panel" style={{ backgroundImage: `linear-gradient(180deg, rgba(12,13,17,0.55), rgba(12,13,17,0.85) 55%, rgba(12,13,17,0.96)), url(${bg})`, backgroundSize: 'cover', backgroundPosition: 'center' }}>
        <div className="glow" style={{ right: -60, bottom: -40, width: 300, height: 300 }} />
        <div className="onb__brand"><Logo size={28} /><span>Sonoro</span></div>
        <div style={{ position: 'relative' }}>
          <div className="eq" style={{ height: 46, marginBottom: 26 }} aria-hidden="true">
            <i style={{ height: '60%' }} /><i style={{ height: '100%' }} /><i style={{ height: '40%' }} /><i style={{ height: '80%' }} /><i style={{ height: '55%' }} />
          </div>
          <div className="display" style={{ fontWeight: 700, fontSize: 40, lineHeight: 1.02 }}>Your library,<br />everywhere.</div>
          <p style={{ color: 'var(--muted)', fontSize: 14.5, lineHeight: 1.55, margin: '16px 0 0', maxWidth: 300 }}>
            Every album, artist and playlist on your server — streamed beautifully.
          </p>
        </div>
        {/* connected server card */}
        <div className="onb__server">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ width: 8, height: 8, borderRadius: 99, background: 'var(--acc)', flexShrink: 0 }} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text)' }}>{server.serverName}</div>
              <div className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>{host} · connected</div>
            </div>
          </div>
          <button type="button" className="onb__change" onClick={switchServer}>Change</button>
        </div>
      </div>

      {/* form */}
      <div className="onb__form">
        <form style={{ width: 380 }} onSubmit={onSubmit} noValidate>
          <div className="eyebrow" style={{ marginBottom: 12 }}>Step 2 of 2 · Account</div>
          <div className="display" style={{ fontWeight: 600, fontSize: 30, marginBottom: 6 }}>Sign in</div>
          <p style={{ color: 'var(--muted)', fontSize: 14, margin: '0 0 30px' }}>Use your Jellyfin account on this server.</p>

          <div style={{ marginBottom: 18 }}>
            <label className="label" htmlFor="username">Username</label>
            <div className="input" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Icon name="artist" size={17} style={{ color: 'var(--faint)' }} />
              <input id="username" name="username" value={user} onChange={(e) => { setUser(e.target.value); if (error) setError(''); }} placeholder="username" autoComplete="username" autoFocus style={inp} />
            </div>
          </div>

          <div style={{ marginBottom: error ? 10 : 18 }}>
            <label className="label" htmlFor="password">Password</label>
            <div className="input" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <input id="password" name="password" value={pass} onChange={(e) => { setPass(e.target.value); if (error) setError(''); }} type={show ? 'text' : 'password'} placeholder="••••••••" autoComplete="current-password" aria-invalid={error ? 'true' : undefined} aria-describedby={error ? 'login-error' : undefined} style={inp} />
              <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} style={{ color: 'var(--faint)', fontSize: 12.5 }}>{show ? 'Hide' : 'Show'}</button>
            </div>
          </div>

          {error && (
            <div id="login-error" role="alert" style={errStyle}>{error}</div>
          )}

          <button type="submit" className="btn btn--accent" style={{ width: '100%', height: 50, opacity: busy ? 0.7 : 1 }} disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
          <div style={{ marginTop: 18 }}>
            <button type="button" onClick={switchServer} style={{ color: 'var(--faint)', fontSize: 13, display: 'flex', alignItems: 'center', gap: 5 }}>
              <Icon name="chevronLeft" size={14} /> Change server
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
