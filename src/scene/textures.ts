/** Canvas-drawn textures — no image downloads needed. */
import * as THREE from 'three';
import { createRng } from '../lib/rng';

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
}

let needles: THREE.CanvasTexture | null = null;
/** A fir sprig seen from above: a stem with needles splayed forward. */
export function needleTexture(): THREE.CanvasTexture {
  if (needles) return needles;
  const [c, g] = canvas(256, 128);
  const rng = createRng(31);
  g.clearRect(0, 0, 256, 128);
  g.lineCap = 'round';
  // needles
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < 46; i++) {
      const x = 14 + (i / 46) * 228;
      const taper = 1 - Math.pow(i / 46, 1.6) * 0.55;
      for (const side of [-1, 1]) {
        const len = (34 + rng.range(-6, 8)) * taper;
        const angle = rng.range(0.85, 1.15) * side;
        const ex = x + Math.cos(angle) * len * 0.55;
        const ey = 64 + Math.sin(angle) * len;
        const l = pass === 0 ? rng.range(150, 190) : rng.range(205, 245);
        g.strokeStyle = `rgb(${l * 0.82 | 0}, ${l | 0}, ${l * 0.78 | 0})`;
        g.lineWidth = pass === 0 ? 3.2 : 2.2;
        g.beginPath();
        g.moveTo(x, 64);
        g.quadraticCurveTo(x + (ex - x) * 0.4, 64 + (ey - 64) * 0.6, ex, ey);
        g.stroke();
      }
    }
  }
  g.strokeStyle = 'rgb(120, 104, 80)';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(4, 64);
  g.lineTo(250, 64);
  g.stroke();
  needles = new THREE.CanvasTexture(c);
  needles.colorSpace = THREE.SRGBColorSpace;
  needles.anisotropy = 4;
  needles.generateMipmaps = true;
  needles.minFilter = THREE.LinearMipmapLinearFilter;
  return needles;
}

const glowCache = new Map<string, THREE.CanvasTexture>();
/** Soft radial glow sprite. */
export function glowTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)', size = 128): THREE.CanvasTexture {
  const key = `${inner}|${outer}|${size}`;
  const hit = glowCache.get(key);
  if (hit) return hit;
  const [c, g] = canvas(size, size);
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.25, inner.replace(/[\d.]+\)$/, '0.45)'));
  grad.addColorStop(1, outer);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  glowCache.set(key, t);
  return t;
}

let flare: THREE.CanvasTexture | null = null;
/** Four-pointed starburst for the topper. */
export function flareTexture(): THREE.CanvasTexture {
  if (flare) return flare;
  const size = 256;
  const [c, g] = canvas(size, size);
  g.translate(size / 2, size / 2);
  g.globalCompositeOperation = 'lighter';
  for (const [angle, len, width] of [
    [0, 125, 3],
    [Math.PI / 2, 125, 3],
    [Math.PI / 4, 70, 2],
    [-Math.PI / 4, 70, 2],
  ] as const) {
    g.save();
    g.rotate(angle);
    const grad = g.createLinearGradient(-len, 0, len, 0);
    grad.addColorStop(0, 'rgba(255,240,210,0)');
    grad.addColorStop(0.5, 'rgba(255,240,210,0.9)');
    grad.addColorStop(1, 'rgba(255,240,210,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.ellipse(0, 0, len, width, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  flare = new THREE.CanvasTexture(c);
  flare.colorSpace = THREE.SRGBColorSpace;
  return flare;
}

let moon: THREE.CanvasTexture | null = null;
export function moonTexture(): THREE.CanvasTexture {
  if (moon) return moon;
  const size = 256;
  const [c, g] = canvas(size, size);
  const cx = size / 2;
  const halo = g.createRadialGradient(cx, cx, 30, cx, cx, cx);
  halo.addColorStop(0, 'rgba(255,248,230,0.55)');
  halo.addColorStop(0.35, 'rgba(220,226,255,0.12)');
  halo.addColorStop(1, 'rgba(220,226,255,0)');
  g.fillStyle = halo;
  g.fillRect(0, 0, size, size);
  const disc = g.createRadialGradient(cx - 10, cx - 10, 4, cx, cx, 34);
  disc.addColorStop(0, '#fffaf0');
  disc.addColorStop(1, '#e9e2d0');
  g.fillStyle = disc;
  g.beginPath();
  g.arc(cx, cx, 34, 0, Math.PI * 2);
  g.fill();
  const rng = createRng(9);
  for (let i = 0; i < 9; i++) {
    g.fillStyle = `rgba(170,160,140,${rng.range(0.08, 0.2)})`;
    g.beginPath();
    g.arc(cx + rng.jitter(22), cx + rng.jitter(22), rng.range(3, 9), 0, Math.PI * 2);
    g.fill();
  }
  moon = new THREE.CanvasTexture(c);
  moon.colorSpace = THREE.SRGBColorSpace;
  return moon;
}
