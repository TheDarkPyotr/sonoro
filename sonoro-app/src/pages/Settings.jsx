import { useState } from 'react';
import Icon from '../components/Icon.jsx';
import { useStore } from '../store.jsx';
import { useAuth } from '../auth/AuthProvider.jsx';

const THEMES = [
  { id: 'sonoro', name: 'Sonoro', desc: 'Warm dark · lime accent' },
  { id: 'flat', name: 'Flat / Techy', desc: 'True black · sharp edges' },
  { id: 'light', name: 'Light', desc: 'Bright surfaces' },
];

const NAV = [
  ['playback', 'music', 'Playback'],
  ['audio', 'volume', 'Audio quality'],
  ['appearance', 'compass', 'Appearance'],
  ['account', 'artist', 'Account'],
  ['server', 'link', 'Server'],
  ['sync', 'repeat', 'Sync & offline'],
];

const ACCENTS = [
  { name: 'Lime', acc: '#ccff00', ink: '#15170a', glow: 'rgba(204,255,0,0.3)' },
  { name: 'Violet', acc: '#8b6cff', ink: '#ffffff', glow: 'rgba(139,108,255,0.3)' },
  { name: 'Blue', acc: '#4d8dff', ink: '#ffffff', glow: 'rgba(77,141,255,0.3)' },
  { name: 'Pink', acc: '#ff5fa2', ink: '#ffffff', glow: 'rgba(255,95,162,0.3)' },
  { name: 'Red', acc: '#ff5a4d', ink: '#ffffff', glow: 'rgba(255,90,77,0.3)' },
  { name: 'Orange', acc: '#ff9036', ink: '#2a1808', glow: 'rgba(255,144,54,0.3)' },
];

function Toggle({ on, onClick }) {
  return <button className={'toggle' + (on ? ' toggle--on' : '')} onClick={onClick}><span className="toggle__dot" /></button>;
}

export default function Settings() {
  const { theme, setTheme } = useStore();
  const { user, server, logout } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [panel, setPanel] = useState('appearance');

  const signOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    await logout(); // AuthProvider clears state and routes back to the connect flow.
  };
  const [cross, setCross] = useState(5);
  const [t, setT] = useState({ gapless: true, normalize: true, autoplay: false });
  const [accent, setAccent] = useState('Lime');

  const flip = (k) => setT((s) => ({ ...s, [k]: !s[k] }));
  const applyAccent = (a) => {
    setAccent(a.name);
    const r = document.documentElement.style;
    r.setProperty('--acc', a.acc); r.setProperty('--acc-ink', a.ink); r.setProperty('--acc-glow', a.glow);
  };
  const scrub = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    setCross(Math.round(((e.clientX - r.left) / r.width) * 12));
  };

  return (
    <div style={{ display: 'flex', minHeight: '100%' }}>
      {/* settings nav */}
      <nav className="settings-nav">
        <div className="display" style={{ fontWeight: 700, fontSize: 24, margin: '0 10px 22px' }}>Settings</div>
        {NAV.map(([key, icon, label]) => (
          <div key={key} className={'set-item' + (panel === key ? ' set-item--active' : '')} onClick={() => setPanel(key)}>
            <Icon name={icon} size={18} />{label}
          </div>
        ))}
      </nav>

      {/* form panel */}
      <div style={{ flex: 1, padding: '34px 38px', maxWidth: 720 }}>
        {panel === 'playback' && (
          <>
            <h2 className="display" style={{ fontWeight: 600, fontSize: 24, margin: '0 0 24px' }}>Playback</h2>
            <div className="form-row">
              <div><div className="form-row__label">Crossfade</div><div className="form-row__hint">Blend the end of one track into the next</div></div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <div className="progress" style={{ width: 160 }} onClick={scrub}>
                  <div className="progress__fill" style={{ width: (cross / 12) * 100 + '%' }} />
                  <div className="progress__thumb" style={{ left: (cross / 12) * 100 + '%', opacity: 1 }} />
                </div>
                <span className="mono" style={{ fontSize: 12, color: '#cfd1d6', width: 34 }}>{cross}s</span>
              </div>
            </div>
            <div className="form-row">
              <div><div className="form-row__label">Gapless playback</div><div className="form-row__hint">No silence between continuous tracks</div></div>
              <Toggle on={t.gapless} onClick={() => flip('gapless')} />
            </div>
            <div className="form-row">
              <div><div className="form-row__label">Normalize volume</div><div className="form-row__hint">Even out loudness across tracks</div></div>
              <Toggle on={t.normalize} onClick={() => flip('normalize')} />
            </div>
            <div className="form-row">
              <div><div className="form-row__label">Autoplay similar</div><div className="form-row__hint">Keep playing related tracks when a queue ends</div></div>
              <Toggle on={t.autoplay} onClick={() => flip('autoplay')} />
            </div>
            <div className="form-row" style={{ borderBottom: 'none' }}>
              <div><div className="form-row__label">Streaming quality</div><div className="form-row__hint">On this network</div></div>
              <div className="select">Lossless (FLAC) <Icon name="chevronDown" size={14} style={{ color: 'var(--faint)' }} /></div>
            </div>
          </>
        )}

        {panel === 'appearance' && (
          <>
            <h2 className="display" style={{ fontWeight: 600, fontSize: 24, margin: '0 0 24px' }}>Appearance</h2>
            <div style={{ marginBottom: 8 }}>
              <div className="form-row__label" style={{ marginBottom: 4 }}>Theme</div>
              <div className="form-row__hint" style={{ marginBottom: 16 }}>Switches the whole interface instantly</div>
              <div className="theme-grid">
                {THEMES.map((th) => (
                  <button key={th.id} className={'theme-card theme-card--' + th.id + (theme === th.id ? ' theme-card--active' : '')} onClick={() => setTheme(th.id)}>
                    <div className="theme-card__preview">
                      <span className="theme-card__bar" />
                      <span className="theme-card__dot" />
                      <span className="theme-card__line" />
                      <span className="theme-card__line theme-card__line--short" />
                    </div>
                    <div className="theme-card__name">{th.name}{theme === th.id && <Icon name="check" size={14} style={{ color: 'var(--acc)' }} />}</div>
                    <div className="theme-card__desc">{th.desc}</div>
                  </button>
                ))}
              </div>
            </div>
            <div className="form-row" style={{ borderBottom: 'none', marginTop: 8 }}>
              <div><div className="form-row__label">Accent</div><div className="form-row__hint">Recolours the whole app instantly</div></div>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                {ACCENTS.map((a) => (
                  <button key={a.name} title={a.name} onClick={() => applyAccent(a)}
                    style={{ width: 24, height: 24, borderRadius: 99, background: a.acc, boxShadow: accent === a.name ? `0 0 0 2px ${a.acc}, 0 0 0 4px var(--bg)` : 'none' }} />
                ))}
              </div>
            </div>
          </>
        )}

        {panel === 'account' && (
          <>
            <h2 className="display" style={{ fontWeight: 600, fontSize: 24, margin: '0 0 24px' }}>Account</h2>
            <div className="form-row">
              <div><div className="form-row__label">Signed in as</div><div className="form-row__hint">Your Jellyfin account on this server</div></div>
              <span style={{ color: 'var(--text)', fontSize: 14, fontWeight: 600 }}>{user?.name || '—'}</span>
            </div>
            <div className="form-row">
              <div><div className="form-row__label">Server</div><div className="form-row__hint">{server?.baseUrl || ''}</div></div>
              <span style={{ color: 'var(--text)', fontSize: 14 }}>{server?.serverName || '—'}</span>
            </div>
            <div className="form-row" style={{ borderBottom: 'none' }}>
              <div><div className="form-row__label">Sign out</div><div className="form-row__hint">Revokes this device's access and returns you to sign-in</div></div>
              <button className="btn btn--ghost" onClick={signOut} disabled={signingOut} style={{ height: 40, opacity: signingOut ? 0.7 : 1 }}>
                {signingOut ? 'Signing out…' : <>Sign out <Icon name="arrowRight" size={15} /></>}
              </button>
            </div>
          </>
        )}

        {!['playback', 'appearance', 'account'].includes(panel) && (
          <>
            <h2 className="display" style={{ fontWeight: 600, fontSize: 24, margin: '0 0 14px', textTransform: 'capitalize' }}>{NAV.find((n) => n[0] === panel)[2]}</h2>
            <p style={{ color: 'var(--muted)', fontSize: 14, lineHeight: 1.6, maxWidth: 460 }}>
              Settings for this section live here — connect them to your Jellyfin server config and user preferences.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
