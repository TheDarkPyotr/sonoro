import { useState } from 'react';

// Real cover art served by the backend image proxy, with a graceful seeded-gradient
// placeholder when there is no artwork or the image fails to load — so the browse
// experience never shows a broken image (FR-006, SC-005). Reuses the `.cover` design
// tokens so it matches the rest of the UI.

const PAIRS = [
  ['#34302a', '#1a1c22'], ['#2a3036', '#16181d'], ['#302a34', '#1a181d'],
  ['#2c3330', '#16181d'], ['#36302a', '#1c1a18'], ['#2a2e38', '#16181d'],
  ['#3a3320', '#16181d'], ['#2e2a36', '#16181d'], ['#332a2e', '#1a181d'],
  ['#2a3338', '#16181d'], ['#3a4216', '#1c2210'], ['#3d2230', '#16181d'],
];

function hash(str = '') {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export default function Art({ src, alt = '', round = 14, style, className = '', children }) {
  const [failed, setFailed] = useState(false);
  const [a, b] = PAIRS[hash(alt) % PAIRS.length];
  const show = Boolean(src) && !failed;
  return (
    <div
      className={`cover ${className}`}
      style={{ background: `linear-gradient(140deg, ${a}, ${b})`, borderRadius: round, ...style }}
    >
      {show && (
        <img
          className="cover__img"
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
        />
      )}
      {children}
    </div>
  );
}
