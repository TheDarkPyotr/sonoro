import { useState } from 'react';
import { Logo } from '../components/Cover.jsx';
import Icon from '../components/Icon.jsx';
import { usePexelsImage } from '../pexels.js';
import { useAuth } from '../auth/AuthProvider.jsx';
import { useNavigate } from 'react-router-dom';

export default function Onboarding() {
  const nav = useNavigate();
  const { verifyServer } = useAuth();
  const [address, setAddress] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const bg = usePexelsImage('bg', 'onboarding', 'large2x') || '/img/waves.jpg';

  async function onSubmit(e) {
    e.preventDefault();
    if (busy) return;
    const value = address.trim();
    if (!value) {
      // Inline validation before any network call (FR-011).
      setError('Enter your server address to continue.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      await verifyServer(value);
      nav('/login');
    } catch (err) {
      setError(err.message || "Couldn't verify this server.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="onb">
      {/* brand panel */}
      <div className="onb__panel" style={{ backgroundImage: `linear-gradient(180deg, rgba(12,13,17,0.5), rgba(12,13,17,0.82) 55%, rgba(12,13,17,0.95)), url(${bg})`, backgroundSize: 'cover', backgroundPosition: 'center' }}>
        <div className="glow" style={{ right: -60, bottom: -40, width: 300, height: 300 }} />
        <div className="onb__brand"><Logo size={28} /><span>Sonoro</span></div>
        <div style={{ position: 'relative' }}>
          <div className="eq" style={{ height: 46, marginBottom: 26 }} aria-hidden="true">
            <i style={{ height: '60%' }} /><i style={{ height: '100%' }} /><i style={{ height: '40%' }} /><i style={{ height: '80%' }} /><i style={{ height: '55%' }} />
          </div>
          <div className="display" style={{ fontWeight: 700, fontSize: 40, lineHeight: 1.02 }}>Connect your<br />Jellyfin server.</div>
          <p style={{ color: 'var(--muted)', fontSize: 14.5, lineHeight: 1.55, margin: '16px 0 0', maxWidth: 320 }}>
            Point Sonoro at your server once — we'll remember it and stream your whole library beautifully.
          </p>
        </div>
        <div className="onb__steps">
          <div className="onb__step onb__step--on"><span>1</span> Server</div>
          <div className="onb__step"><span>2</span> Account</div>
        </div>
        <div className="mono" style={{ fontSize: 10, color: 'rgba(255,255,255,0.4)', letterSpacing: '0.1em' }}>Imagery via Pexels</div>
      </div>

      {/* form */}
      <div className="onb__form">
        <form style={{ width: 380 }} onSubmit={onSubmit} noValidate>
          <div className="eyebrow" style={{ marginBottom: 12 }}>Step 1 of 2 · Server</div>
          <div className="display" style={{ fontWeight: 600, fontSize: 30, marginBottom: 6 }}>Add your server</div>
          <p style={{ color: 'var(--muted)', fontSize: 14, margin: '0 0 30px' }}>Where does your music live?</p>

          <div style={{ marginBottom: error ? 10 : 18 }}>
            <label className="label" htmlFor="server-address">Server address</label>
            <div className="input" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Icon name="link" size={17} style={{ color: 'var(--faint)' }} />
              <input
                id="server-address"
                name="address"
                value={address}
                onChange={(e) => { setAddress(e.target.value); if (error) setError(''); }}
                placeholder="media.home.lan:8096"
                autoFocus
                autoComplete="url"
                inputMode="url"
                aria-invalid={error ? 'true' : undefined}
                aria-describedby={error ? 'server-address-error' : 'server-address-hint'}
                style={inp}
              />
            </div>
            <div id="server-address-hint" style={{ color: 'var(--faint)', fontSize: 11.5, marginTop: 7 }}>
              http or https — we'll figure out the scheme. Include a port if your server uses one.
            </div>
          </div>

          {error && (
            <div id="server-address-error" role="alert" style={errStyle}>{error}</div>
          )}

          <button type="submit" className="btn btn--accent" style={{ width: '100%', height: 50, opacity: busy ? 0.7 : 1 }} disabled={busy}>
            {busy ? 'Checking server…' : <>Continue <Icon name="arrowRight" size={16} /></>}
          </button>
        </form>
      </div>
    </div>
  );
}

const inp = { flex: 1, minWidth: 0, background: 'none', border: 'none', outline: 'none', color: 'var(--text)', fontSize: 15 };
const errStyle = { color: '#ff6b6b', fontSize: 13, margin: '0 0 18px', lineHeight: 1.4 };
