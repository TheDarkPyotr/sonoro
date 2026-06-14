import { usePexels } from '../usePexels.js';

// Full-bleed Pexels background with a gradient overlay on top.
// Falls back to avg-color / a bundled image while the photo loads.
export default function PexBg({ query, keyId = '', orientation = 'landscape', field = 'landscape', overlay, fallback, style, className = '', children }) {
  const photo = usePexels(query, keyId, { orientation, field });
  const img = photo?.url || fallback;
  return (
    <div className={className} style={{ position: 'relative', overflow: 'hidden', backgroundColor: photo?.avg || '#15161b', ...style }}>
      {img && (
        <div style={{ position: 'absolute', inset: 0, backgroundImage: `url(${img})`, backgroundSize: 'cover', backgroundPosition: 'center' }} />
      )}
      {overlay && <div style={{ position: 'absolute', inset: 0, background: overlay }} />}
      <div style={{ position: 'relative', height: '100%' }}>{children}</div>
    </div>
  );
}
