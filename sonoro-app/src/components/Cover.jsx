// Cover art. Pulls a real photo from Pexels per category (album/artist/playlist),
// falling back to a seeded gradient + avg color while loading or if offline.
import { usePexels } from '../usePexels.js';

const PAIRS = [
  ['#34302a', '#1a1c22'], ['#2a3036', '#16181d'], ['#302a34', '#1a181d'],
  ['#2c3330', '#16181d'], ['#36302a', '#1c1a18'], ['#2a2e38', '#16181d'],
  ['#3a3320', '#16181d'], ['#2e2a36', '#16181d'], ['#332a2e', '#1a181d'],
  ['#2a3338', '#16181d'], ['#3a4216', '#1c2210'], ['#3d2230', '#16181d'],
];

// query term per content kind — one request per term fills the whole category
const QUERY = {
  album: 'abstract texture art',
  artist: 'musician portrait studio',
  playlist: 'concert lights mood',
  genre: 'colorful abstract',
};

function hash(str = '') {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export default function Cover({ seed = '', kind = 'album', query, field = 'medium', round = 14, label, style, className = '', children }) {
  const [a, b] = PAIRS[hash(seed) % PAIRS.length];
  const q = query || QUERY[kind] || QUERY.album;
  const photo = usePexels(q, seed, { field });
  return (
    <div
      className={`cover ${className}`}
      style={{
        background: photo?.avg ? photo.avg : `linear-gradient(140deg, ${a}, ${b})`,
        borderRadius: round,
        ...style,
      }}
    >
      {photo?.url && <img className="cover__img" src={photo.url} alt={photo.alt || ''} loading="lazy" decoding="async" />}
      {children}
      {label && <span className="cover__label">{label}</span>}
    </div>
  );
}

export function Logo({ size = 26 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <circle cx="15" cy="32" r="6" fill="var(--acc)" />
      <path d="M29 16a22 22 0 0 1 0 32" stroke="var(--acc)" strokeWidth="5.5" strokeLinecap="round" />
      <path d="M40 9a34 34 0 0 1 0 46" stroke="#7d8a2e" strokeWidth="5.5" strokeLinecap="round" />
    </svg>
  );
}
