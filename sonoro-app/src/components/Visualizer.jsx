import { useEffect, useRef } from 'react';

// --- color helpers (derive a tonal palette from the cover's avg color) ---
function hexToRgb(hex) {
  if (!hex || hex[0] !== '#' || hex.length < 7) return [60, 90, 120];
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}
function rgbToHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0; const l = (max + min) / 2;
  const d = max - min;
  if (d) {
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return [h, s, l];
}
const hsl = (h, s, l, a = 1) => `hsla(${(h + 360) % 360}, ${Math.round(Math.max(0, Math.min(1, s)) * 100)}%, ${Math.round(Math.max(0, Math.min(1, l)) * 100)}%, ${a})`;

// Canvas visualizer in the spirit of audioMotion (radial spectrum) + butterchurn
// (flowing nebula). Tones are derived from the cover color. Reacts to play state.
export default function Visualizer({ color = '#2a6f6f', playing = true, preset = 'spectrum' }) {
  const ref = useRef(null);
  const props = useRef({ color, playing, preset });
  props.current = { color, playing, preset };

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext('2d');
    let raf, W = 0, H = 0, dpr = Math.min(2, window.devicePixelRatio || 1);
    const N = 72;
    const spec = new Float32Array(N);
    const phase = new Float32Array(N).map(() => Math.random() * 6.28);
    let energy = 0, t0 = performance.now();

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      W = r.width; H = r.height;
      canvas.width = Math.max(1, W * dpr); canvas.height = Math.max(1, H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(canvas);

    const draw = (now) => {
      const { color, playing, preset } = props.current;
      const t = (now - t0) / 1000;
      const [h, s, l] = rgbToHsl(hexToRgb(color));
      const baseL = Math.max(0.42, Math.min(0.7, l + 0.12));
      energy += ((playing ? 1 : 0) - energy) * 0.05;

      // synthetic spectrum: bass-weighted, evolving
      const beat = 0.5 + 0.5 * Math.sin(t * 3.0);
      for (let i = 0; i < N; i++) {
        const bass = Math.pow(1 - i / N, 1.8);
        const wob = 0.5 + 0.5 * Math.sin(t * (1.4 + i * 0.05) + phase[i]);
        const target = energy * (0.18 + bass * 0.95 * (0.45 + 0.55 * beat)) * (0.4 + 0.6 * wob);
        spec[i] += (target - spec[i]) * 0.18;
      }

      ctx.clearRect(0, 0, W, H);
      const cx = W / 2, cy = H / 2;

      // --- nebula glow (butterchurn-ish) ---
      ctx.globalCompositeOperation = 'lighter';
      const blobs = preset === 'nebula' ? 5 : 3;
      for (let b = 0; b < blobs; b++) {
        const a = t * (0.18 + b * 0.05) + b * 2.1;
        const rad = Math.min(W, H) * (0.16 + 0.05 * b) * (1 + 0.18 * energy * Math.sin(t * 2 + b));
        const bx = cx + Math.cos(a) * W * 0.16;
        const by = cy + Math.sin(a * 1.3) * H * 0.16;
        const g = ctx.createRadialGradient(bx, by, 0, bx, by, rad);
        const hh = h + (b - blobs / 2) * 26;
        g.addColorStop(0, hsl(hh, s * 0.9, baseL + 0.08, 0.5 * (0.4 + 0.6 * energy)));
        g.addColorStop(1, hsl(hh, s, baseL, 0));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(bx, by, rad, 0, 6.2832); ctx.fill();
      }

      // --- radial spectrum bars (audioMotion-ish) ---
      const inner = Math.min(W, H) * 0.16;
      const maxLen = Math.min(W, H) * 0.30;
      ctx.lineCap = 'round';
      for (let i = 0; i < N; i++) {
        const ang = (i / N) * Math.PI * 2 - Math.PI / 2;
        const len = inner + spec[i] * maxLen;
        const x1 = cx + Math.cos(ang) * inner, y1 = cy + Math.sin(ang) * inner;
        const x2 = cx + Math.cos(ang) * len, y2 = cy + Math.sin(ang) * len;
        const hue = h + (i / N) * 60 - 30;
        ctx.strokeStyle = hsl(hue, Math.min(1, s + 0.15), baseL + 0.12, 0.85);
        ctx.lineWidth = preset === 'nebula' ? 2.5 : 4;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        // mirror dots outward for sparkle
        if (preset === 'spectrum') {
          ctx.fillStyle = hsl(hue, s, baseL + 0.22, 0.5 * spec[i] + 0.1);
          ctx.beginPath(); ctx.arc(x2, y2, 1.6 + spec[i] * 3, 0, 6.2832); ctx.fill();
        }
      }

      // central pulse ring
      ctx.globalCompositeOperation = 'source-over';
      ctx.beginPath();
      ctx.arc(cx, cy, inner * (0.82 + 0.06 * Math.sin(t * 6) * energy), 0, 6.2832);
      ctx.strokeStyle = hsl(h, s, baseL + 0.2, 0.25 + 0.4 * energy);
      ctx.lineWidth = 2; ctx.stroke();

      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);

  return <canvas ref={ref} className="viz-canvas" />;
}
