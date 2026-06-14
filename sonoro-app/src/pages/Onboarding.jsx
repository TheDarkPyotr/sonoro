import { useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { Logo } from '../components/Cover.jsx';
import Icon from '../components/Icon.jsx';
import { usePexelsImage } from '../pexels.js';

function Field({ label, hint, optional, children }) {
  return (
    <div style={{ marginBottom: 18 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <label className="label" style={{ margin: 0 }}>{label}</label>
        {optional && <span className="mono" style={{ fontSize: 9.5, letterSpacing: '0.14em', color: 'var(--faint)', textTransform: 'uppercase' }}>Optional</span>}
      </div>
      {children}
      {hint && <div style={{ color: 'var(--faint)', fontSize: 11.5, marginTop: 7 }}>{hint}</div>}
    </div>
  );
}

export default function Onboarding() {
  const nav = useNavigate();
  const [form, setForm] = useState({ name: 'Living Room Server', url: 'https://media.home.lan', publicUrl: '' });
  const [remember, setRemember] = useState(true);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const bg = usePexelsImage('bg', 'onboarding', 'large2x') || '/img/waves.jpg';

  return (
    <div className="onb">
      {/* brand panel */}
      <div className="onb__panel" style={{ backgroundImage: `linear-gradient(180deg, rgba(12,13,17,0.5), rgba(12,13,17,0.82) 55%, rgba(12,13,17,0.95)), url(${bg})`, backgroundSize: 'cover', backgroundPosition: 'center' }}>
        <div className="glow" style={{ right: -60, bottom: -40, width: 300, height: 300 }} />
        <div className="onb__brand"><Logo size={28} /><span>Sonoro</span></div>
        <div style={{ position: 'relative' }}>
          <div className="eq" style={{ height: 46, marginBottom: 26 }}>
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
        <form style={{ width: 380 }} onSubmit={(e) => { e.preventDefault(); nav('/login'); }}>
          <div className="eyebrow" style={{ marginBottom: 12 }}>Step 1 of 2 · Server</div>
          <div className="display" style={{ fontWeight: 600, fontSize: 30, marginBottom: 6 }}>Add your server</div>
          <p style={{ color: 'var(--muted)', fontSize: 14, margin: '0 0 30px' }}>Where does your music live?</p>

          <Field label="Server name" hint="A friendly name shown across Sonoro.">
            <div className="input" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Icon name="grid" size={17} style={{ color: 'var(--faint)' }} />
              <input value={form.name} onChange={set('name')} placeholder="Living Room Server" style={inp} />
            </div>
          </Field>

          <Field label="Server URL" hint="Local address used on your home network.">
            <div className="input" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Icon name="link" size={17} style={{ color: 'var(--faint)' }} />
              <input value={form.url} onChange={set('url')} placeholder="https://media.home.lan" style={inp} />
            </div>
          </Field>

          <Field label="Public URL" optional hint="Used automatically when you're away from home.">
            <div className="input" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Icon name="radio" size={17} style={{ color: 'var(--faint)' }} />
              <input value={form.publicUrl} onChange={set('publicUrl')} placeholder="https://jelly.example.com" style={inp} />
            </div>
          </Field>

          <button type="button" style={{ display: 'flex', alignItems: 'center', gap: 9, margin: '4px 0 26px' }} onClick={() => setRemember(!remember)}>
            <span className={'toggle' + (remember ? ' toggle--on' : '')}><span className="toggle__dot" /></span>
            <span style={{ color: '#cfd1d6', fontSize: 13.5 }}>Remember this server</span>
          </button>

          <button type="submit" className="btn btn--accent" style={{ width: '100%', height: 50 }}>
            Continue <Icon name="arrowRight" size={16} />
          </button>
          <div style={{ textAlign: 'center', marginTop: 18, color: 'var(--faint)', fontSize: 13 }}>
            Have a code? <span style={{ color: 'var(--acc)' }}>Use Quick Connect</span>
          </div>
        </form>
      </div>
    </div>
  );
}

const inp = { flex: 1, minWidth: 0, background: 'none', border: 'none', outline: 'none', color: 'var(--text)', fontSize: 15 };
