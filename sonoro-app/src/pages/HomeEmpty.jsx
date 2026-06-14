import { Link, useNavigate } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { useStore } from '../store.jsx';
import { usePexelsImage } from '../pexels.js';

// Empty-state Home — same cinematic-spotlight language (full-bleed dark hero,
// striped texture, lime accent, big display type) but for a fresh/empty library.
export default function HomeEmpty({ previewing, onExit }) {
  const nav = useNavigate();
  const { openPlaylistEditor } = useStore();
  const bg = usePexelsImage('bg', 'home-empty', 'large2x') || '/img/spiral.jpg';

  return (
    <div>
      {/* full-bleed cinematic hero — empty */}
      <div style={{ position: 'relative', minHeight: 460, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ position: 'absolute', inset: 0, backgroundImage: `url(${bg})`, backgroundSize: 'cover', backgroundPosition: 'center', opacity: 0.5 }} />
        <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(90% 90% at 50% 0%, rgba(29,33,16,0.6) 0%, var(--bg) 68%)' }} />
        <div style={{ position: 'absolute', inset: 0, background: 'repeating-linear-gradient(120deg, rgba(255,255,255,0.015), rgba(255,255,255,0.015) 22px, transparent 22px, transparent 44px)' }} />
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(0deg, var(--bg) 3%, transparent 55%)' }} />

        {previewing && (
          <button className="chip" onClick={onExit} style={{ position: 'absolute', top: 18, right: 30, zIndex: 3 }}>
            <Icon name="x" size={13} /> Exit empty-state preview
          </button>
        )}

        <div style={{ position: 'relative', textAlign: 'center', maxWidth: 560, padding: '0 30px' }}>
          {/* animated equalizer mark */}
          <div className="eq" style={{ height: 40, justifyContent: 'center', marginBottom: 26 }}>
            <i style={{ height: '55%' }} /><i style={{ height: '100%' }} /><i style={{ height: '40%' }} /><i style={{ height: '80%' }} /><i style={{ height: '60%' }} />
          </div>
          <div className="eyebrow" style={{ letterSpacing: '0.3em', marginBottom: 16 }}>Welcome to Sonoro</div>
          <h1 className="display" style={{ fontWeight: 700, fontSize: 52, lineHeight: 0.98, letterSpacing: '-0.02em', margin: '0 0 16px' }}>
            Your library is<br />waiting for sound.
          </h1>
          <p style={{ color: 'var(--muted)', fontSize: 16, lineHeight: 1.55, margin: '0 auto 30px', maxWidth: 420 }}>
            Connect your Jellyfin server to pull in albums and artists, or start a playlist and build it track by track.
          </p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
            <button className="btn btn--accent" onClick={() => nav('/onboarding')}><Icon name="link" size={16} />Connect a library</button>
            <button className="btn btn--ghost" onClick={openPlaylistEditor}><Icon name="plus" size={16} />Create a playlist</button>
          </div>
        </div>
      </div>

      {/* ghost sections — show where content will appear */}
      <div className="page" style={{ paddingTop: 8 }}>
        <div className="section-head"><h2 className="section-title" style={{ color: 'var(--faint)' }}>Most played</h2></div>
        <div className="grid grid--6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i}>
              <div className="ghost-card" />
              <div className="ghost-line" style={{ width: '70%' }} />
              <div className="ghost-line" style={{ width: '45%' }} />
            </div>
          ))}
        </div>

        <div className="section-head"><h2 className="section-title" style={{ color: 'var(--faint)' }}>Recommended artists</h2></div>
        <div className="grid grid--6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <div className="ghost-card" style={{ borderRadius: '50%' }} />
              <div className="ghost-line" style={{ width: '60%' }} />
            </div>
          ))}
        </div>

        <div style={{ textAlign: 'center', color: 'var(--faint)', fontSize: 13, padding: '26px 0 10px' }}>
          Nothing here yet — your music will appear in these rows once your library is connected.
        </div>
      </div>
    </div>
  );
}
