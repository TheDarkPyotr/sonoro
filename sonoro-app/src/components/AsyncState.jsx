import Icon from './Icon.jsx';
import { messageForCode } from '../api/client.js';

// Shared loading / error / empty states for data-backed pages. Each is screen-reader
// friendly (announced via role) and never leaves the user on a blank screen or an
// indefinite spinner (FR-010, FR-012, SC-007).

export function Loading({ label = 'Loading…' }) {
  return (
    <div className="state state--loading" role="status" aria-live="polite" style={stateStyle}>
      <div className="eq" aria-hidden="true" style={{ height: 28, justifyContent: 'center', marginBottom: 14 }}>
        <i style={{ height: '55%' }} /><i style={{ height: '100%' }} /><i style={{ height: '40%' }} /><i style={{ height: '80%' }} />
      </div>
      <span style={{ color: 'var(--muted)', fontSize: 14 }}>{label}</span>
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  const message = error?.code ? messageForCode(error.code, error.message) : (error?.message || 'Something went wrong.');
  return (
    <div className="state state--error" role="alert" style={stateStyle}>
      <Icon name="x" size={22} />
      <p style={{ color: 'var(--muted)', fontSize: 14, margin: '12px 0 18px', maxWidth: 360, textAlign: 'center' }}>{message}</p>
      {onRetry && (
        <button className="btn btn--accent" style={{ padding: '9px 20px' }} onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function Empty({ title = 'Nothing here yet', sub }) {
  return (
    <div className="state state--empty" role="status" style={stateStyle}>
      <h2 className="section-title" style={{ marginBottom: 6 }}>{title}</h2>
      {sub && <p style={{ color: 'var(--muted)', fontSize: 14, textAlign: 'center', maxWidth: 360 }}>{sub}</p>}
    </div>
  );
}

const stateStyle = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '64px 24px',
  minHeight: 200,
};
