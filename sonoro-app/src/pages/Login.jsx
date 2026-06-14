import { useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { Logo } from '../components/Cover.jsx';
import Icon from '../components/Icon.jsx';
import { usePexelsImage } from '../pexels.js';

function Field({ label, children }) {
  return (
    <div style={{ marginBottom: 18 }}>
      <label className="label" style={{ marginBottom: 8 }}>{label}</label>
      {children}
    </div>
  );
}

const inp = { flex: 1, minWidth: 0, background: 'none', border: 'none', outline: 'none', color: 'var(--text)', fontSize: 15 };

export default function Login() {
  const nav = useNavigate();
  const [user, setUser] = useState('alex');
  const [pass, setPass] = useState('password');
  const [show, setShow] = useState(false);
  const [keep, setKeep] = useState(true);
  const [instant, setInstant] = useState(true);
  const bg = usePexelsImage('vinyl', 'login', 'large2x') || '/img/vinyl.jpg';

  return (
    <div className="onb">
      {/* brand panel */}
      <div className="onb__panel" style={{ backgroundImage: `linear-gradient(180deg, rgba(12,13,17,0.55), rgba(12,13,17,0.85) 55%, rgba(12,13,17,0.96)), url(${bg})`, backgroundSize: 'cover', backgroundPosition: 'center' }}>
        <div className="glow" style={{ right: -60, bottom: -40, width: 300, height: 300 }} />
        <div className="onb__brand"><Logo size={28} /><span>Sonoro</span></div>
        <div style={{ position: 'relative' }}>
          <div className="eq" style={{ height: 46, marginBottom: 26 }}>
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
              <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text)' }}>Living Room Server</div>
              <div className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>media.home.lan · connected</div>
            </div>
          </div>
          <button className="onb__change" onClick={() => nav('/onboarding')}>Change</button>
        </div>
      </div>

      {/* form */}
      <div className="onb__form">
        <form style={{ width: 380 }} onSubmit={(e) => { e.preventDefault(); nav('/'); }}>
          <div className="eyebrow" style={{ marginBottom: 12 }}>Step 2 of 2 · Account</div>
          <div className="display" style={{ fontWeight: 600, fontSize: 30, marginBottom: 6 }}>Sign in</div>
          <p style={{ color: 'var(--muted)', fontSize: 14, margin: '0 0 30px' }}>Use your Jellyfin account on this server.</p>

          <Field label="Username">
            <div className="input" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Icon name="artist" size={17} style={{ color: 'var(--faint)' }} />
              <input value={user} onChange={(e) => setUser(e.target.value)} placeholder="username" style={inp} />
            </div>
          </Field>

          <Field label="Password">
            <div className="input" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Icon name="heart" size={17} style={{ color: 'var(--faint)', opacity: 0 }} />
              <input value={pass} onChange={(e) => setPass(e.target.value)} type={show ? 'text' : 'password'} placeholder="••••••••" style={inp} />
              <button type="button" onClick={() => setShow((s) => !s)} style={{ color: 'var(--faint)', fontSize: 12.5 }}>{show ? 'Hide' : 'Show'}</button>
            </div>
          </Field>

          {/* prefer instant mix */}
          <button type="button" className="onb__opt" onClick={() => setInstant((v) => !v)}>
            <div style={{ textAlign: 'left' }}>
              <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text)' }}>Prefer Instant Mix</div>
              <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2 }}>Start an endless mix when you pick a song</div>
            </div>
            <span className={'toggle' + (instant ? ' toggle--on' : '')}><span className="toggle__dot" /></span>
          </button>

          <button type="button" style={{ display: 'flex', alignItems: 'center', gap: 9, margin: '16px 0 26px' }} onClick={() => setKeep(!keep)}>
            <span className={'toggle' + (keep ? ' toggle--on' : '')}><span className="toggle__dot" /></span>
            <span style={{ color: '#cfd1d6', fontSize: 13.5 }}>Keep me signed in</span>
          </button>

          <button type="submit" className="btn btn--accent" style={{ width: '100%', height: 50 }}>Sign in</button>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 18 }}>
            <button type="button" onClick={() => nav('/onboarding')} style={{ color: 'var(--faint)', fontSize: 13, display: 'flex', alignItems: 'center', gap: 5 }}>
              <Icon name="chevronLeft" size={14} /> Change server
            </button>
            <span style={{ color: 'var(--faint)', fontSize: 13 }}>Use a <span style={{ color: 'var(--acc)' }}>Quick Connect code</span></span>
          </div>
        </form>
      </div>
    </div>
  );
}
