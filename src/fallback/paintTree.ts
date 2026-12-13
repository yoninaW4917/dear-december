import type { TreeModel } from '../tree/generator';
import { TREE } from '../tree/shape';
import type { TopperStyle } from '../types';

export interface View2D {
  /** Viewer azimuth in radians (0 = front). */
  rot: number;
  /** Pixels per world unit. */
  k: number;
  /** Canvas-space x of the trunk and y of the ground. */
  cx: number;
  groundY: number;
}

/** World → canvas, with a whisper of perspective so the tree feels round. */
export function project(view: View2D, x: number, y: number, z: number) {
  const c = Math.cos(view.rot);
  const s = Math.sin(view.rot);
  const xr = x * c - z * s;
  const depth = x * s + z * c;
  const p = 1 + depth * 0.035;
  return { x: view.cx + xr * view.k * p, y: view.groundY - y * view.k, depth, p };
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

interface PaintOptions {
  day: boolean;
  glow: [number, number, number];
  stride?: number;
  topper: TopperStyle;
  garland: boolean;
}

/** Paints the procedural fir with canvas strokes: back to front, inside to out. */
export function paintTree(ctx: CanvasRenderingContext2D, model: TreeModel, view: View2D, opts: PaintOptions) {
  const { k } = view;
  const { tufts, branches } = model;
  const stride = opts.stride ?? 1;
  const light = opts.day ? 1.25 : 0.82;
  ctx.save();
  ctx.lineCap = 'round';

  // Trunk and the shadowy core that stops the sky showing through.
  const base = project(view, 0, 0, 0);
  ctx.fillStyle = opts.day ? '#4a3221' : '#24170e';
  ctx.fillRect(base.x - 0.09 * k, view.groundY - 0.62 * k, 0.18 * k, 0.62 * k);
  ctx.beginPath();
  const steps = 24;
  for (let i = 0; i <= steps; i++) {
    const y = TREE.foliageBase + ((TREE.foliageTop - TREE.foliageBase) * i) / steps;
    const r = 0.55 * TREE.baseRadius * Math.pow(1 - i / steps, TREE.exponent);
    ctx.lineTo(view.cx + r * k, view.groundY - y * k);
  }
  for (let i = steps; i >= 0; i--) {
    const y = TREE.foliageBase + ((TREE.foliageTop - TREE.foliageBase) * i) / steps;
    const r = 0.55 * TREE.baseRadius * Math.pow(1 - i / steps, TREE.exponent);
    ctx.lineTo(view.cx - r * k, view.groundY - y * k);
  }
  ctx.closePath();
  ctx.fillStyle = opts.day ? '#163626' : '#06140d';
  ctx.fill();

  // Branch stems.
  ctx.strokeStyle = opts.day ? '#2a2016' : '#140e09';
  ctx.lineWidth = Math.max(1, 0.022 * k);
  ctx.globalAlpha = 0.8;
  for (const b of branches) {
    ctx.beginPath();
    for (let i = 0; i < b.pts.length; i += 3) {
      const p = project(view, b.pts[i], b.pts[i + 1], b.pts[i + 2]);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Needle tufts, sorted by depth.
  const n = Math.floor(tufts.count / stride);
  const order = new Uint32Array(n);
  const depths = new Float32Array(tufts.count);
  const c = Math.cos(view.rot);
  const s = Math.sin(view.rot);
  for (let j = 0; j < n; j++) {
    const i = j * stride;
    order[j] = i;
    depths[i] = tufts.center[i * 3] * s + tufts.center[i * 3 + 2] * c;
  }
  order.sort((a, b) => depths[a] - depths[b]);

  const [gr, gg, gb] = opts.glow;
  for (let j = 0; j < n; j++) {
    const i = order[j];
    const cx = tufts.center[i * 3];
    const cy = tufts.center[i * 3 + 1];
    const cz = tufts.center[i * 3 + 2];
    const tx = tufts.tangent[i * 3];
    const ty = tufts.tangent[i * 3 + 1];
    const tz = tufts.tangent[i * 3 + 2];
    const half = tufts.size[i] * 0.5;
    const a = project(view, cx - tx * half, cy - ty * half, cz - tz * half);
    const b = project(view, cx + tx * half, cy + ty * half, cz + tz * half);
    const ao = tufts.ao[i];
    const depth = depths[i];
    const r0 = Math.hypot(cx, cz) || 1;
    const front = Math.max(0, Math.min(1, 0.5 + (0.5 * depth) / r0));
    const shade = tufts.shade[i] * 0.12;
    let lum = (0.35 + 0.65 * ao) * (0.55 + 0.45 * front) * (1 + shade) * light;
    if (opts.day) lum = Math.min(1.3, lum);
    let r = 30 * lum;
    let g = 78 * lum;
    let bl = 52 * lum;
    const glow = tufts.glow[i] * (opts.day ? 0.15 : 0.9);
    r += gr * glow * 0.55;
    g += gg * glow * 0.35;
    bl += gb * glow * 0.15;
    const snow = tufts.snow[i] * ao * 0.75;
    r = mix(r, 232, snow);
    g = mix(g, 238, snow);
    bl = mix(bl, 242, snow);
    ctx.strokeStyle = `rgb(${r | 0},${g | 0},${bl | 0})`;
    ctx.lineWidth = Math.max(0.9, tufts.size[i] * k * 0.42 * a.p);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  // Bead garland, front half only (the back is hidden by needles).
  if (opts.garland) {
    ctx.fillStyle = opts.day ? '#c9a45c' : '#d9b56e';
    const g = model.garland;
    for (let i = 0; i < g.length; i += 3 * stride) {
      const p = project(view, g[i], g[i + 1], g[i + 2]);
      const r0 = Math.hypot(g[i], g[i + 2]) || 1;
      if (p.depth < r0 * 0.15) continue;
      ctx.globalAlpha = 0.6 + 0.4 * (p.depth / r0);
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.8, 0.018 * k), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  paintTopper(ctx, view, opts.topper);
  ctx.restore();
}

function paintTopper(ctx: CanvasRenderingContext2D, view: View2D, style: TopperStyle) {
  const p = project(view, 0, TREE.topperY, 0);
  const k = view.k;
  const halo = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 0.7 * k);
  halo.addColorStop(0, 'rgba(255,228,170,0.55)');
  halo.addColorStop(1, 'rgba(255,200,120,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(p.x - 0.7 * k, p.y - 0.7 * k, 1.4 * k, 1.4 * k);

  const gold = ctx.createLinearGradient(p.x - 0.2 * k, p.y - 0.25 * k, p.x + 0.2 * k, p.y + 0.25 * k);
  gold.addColorStop(0, '#fff1c8');
  gold.addColorStop(0.45, '#e2bd72');
  gold.addColorStop(1, '#8f6b2c');
  ctx.fillStyle = gold;
  ctx.beginPath();
  if (style === 'finial') {
    const h = 0.42 * k;
    ctx.moveTo(p.x, p.y - h * 0.75);
    ctx.bezierCurveTo(p.x + 0.04 * k, p.y - h * 0.3, p.x + 0.13 * k, p.y, p.x, p.y + h * 0.25);
    ctx.bezierCurveTo(p.x - 0.13 * k, p.y, p.x - 0.04 * k, p.y - h * 0.3, p.x, p.y - h * 0.75);
  } else {
    const points = style === 'north-star' ? 8 : 5;
    const outer = (style === 'north-star' ? 0.26 : 0.22) * k;
    const inner = outer * (style === 'north-star' ? 0.28 : 0.45);
    for (let i = 0; i < points * 2; i++) {
      const long = style === 'north-star' && i % 4 === 0;
      const r = i % 2 === 0 ? (long ? outer * 1.35 : outer) : inner;
      const a = (Math.PI * i) / points - Math.PI / 2;
      ctx.lineTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r);
    }
  }
  ctx.closePath();
  ctx.fill();
}

export interface ProjectedLight {
  x: number;
  y: number;
  color: string;
  front: number;
  phase: number;
  lit: boolean;
}

export function projectLights(model: TreeModel, view: View2D, palette: string[], litFraction: number): ProjectedLight[] {
  const { lights } = model;
  const out: ProjectedLight[] = [];
  const litCount = Math.round(lights.count * litFraction);
  for (let i = 0; i < lights.count; i++) {
    const x = lights.position[i * 3];
    const y = lights.position[i * 3 + 1];
    const z = lights.position[i * 3 + 2];
    const p = project(view, x, y, z);
    const r0 = Math.hypot(x, z) || 1;
    out.push({
      x: p.x,
      y: p.y,
      color: palette[lights.palette[i] % palette.length],
      front: Math.max(0, Math.min(1, 0.5 + (0.5 * p.depth) / r0)),
      phase: lights.phase[i],
      lit: lights.rank[i] < litCount,
    });
  }
  return out;
}
