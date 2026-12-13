/**
 * Procedural fir. Grows branches (one aimed at every ornament slot, plus
 * fillers), alternating twigs, needle tufts, fairy-light positions and a
 * draped bead garland. Pure data — rendered by the 3D scene and the 2D painter.
 */
import { createRng, type Rng } from '../lib/rng';
import { getSlots, silhouetteRadius, TREE } from './shape';

export interface TreeDetail {
  /** 1 = desktop density. */
  foliage: number;
  lights: number;
  garlandSpacing: number;
}

export const DETAIL: Record<'high' | 'medium' | 'low' | 'paint', TreeDetail> = {
  high: { foliage: 1, lights: 340, garlandSpacing: 0.03 },
  medium: { foliage: 0.62, lights: 240, garlandSpacing: 0.036 },
  low: { foliage: 0.46, lights: 170, garlandSpacing: 0.044 },
  paint: { foliage: 0.5, lights: 150, garlandSpacing: 0.05 },
};

export interface Branch {
  /** Flattened xyz samples from trunk to tip. */
  pts: number[];
  length: number;
  y: number;
}

/** Needle tufts as a structure of arrays. */
export interface Tufts {
  count: number;
  center: Float32Array; // xyz
  tangent: Float32Array; // xyz (unit)
  size: Float32Array; // length
  ao: Float32Array; // 0 (deep inside) .. 1 (outer tip)
  snow: Float32Array; // 0..1
  glow: Float32Array; // warm light bleed from nearby fairy lights
  roll: Float32Array; // random roll, radians
  shade: Float32Array; // per-tuft colour variation -1..1
}

export interface Lights {
  count: number;
  position: Float32Array; // xyz
  phase: Float32Array;
  /** Random rank: lights with rank < litCount are on. */
  rank: Uint16Array;
  /** Normalised height 0..1 for the illumination wave. */
  height: Float32Array;
  palette: Uint8Array; // index into the light palette (vintage strings)
}

export interface TreeModel {
  branches: Branch[];
  tufts: Tufts;
  lights: Lights;
  garland: Float32Array; // xyz bead positions
}

interface BranchParams {
  angle: number;
  originY: number;
  length: number;
  pitch: number;
  droop: number;
  bend: number;
  tipLift: number;
}

function sampleBranch(p: BranchParams, step = 0.07): Branch {
  const pts: number[] = [];
  const n = Math.max(3, Math.ceil(p.length / step));
  for (let i = 0; i <= n; i++) {
    const d = 0.06 + (p.length - 0.06) * (i / n);
    const u = d / p.length;
    const phi = p.angle + p.bend * u * u;
    const lift = Math.max(0, u - 0.62);
    const h = p.originY + p.pitch * d - p.droop * d * d + p.tipLift * lift * lift * p.length;
    pts.push(Math.sin(phi) * d, h, Math.cos(phi) * d);
  }
  return { pts, length: p.length, y: p.originY };
}

function pointAt(b: Branch, u: number, out: number[]): number[] {
  const n = b.pts.length / 3 - 1;
  const f = Math.min(n - 1e-6, Math.max(0, u * n));
  const i = Math.floor(f);
  const t = f - i;
  for (let k = 0; k < 3; k++) out[k] = b.pts[i * 3 + k] * (1 - t) + b.pts[(i + 1) * 3 + k] * t;
  return out;
}

function tangentAt(b: Branch, u: number, out: number[]): number[] {
  const n = b.pts.length / 3 - 1;
  const i = Math.min(n - 1, Math.max(0, Math.floor(u * n)));
  let x = b.pts[(i + 1) * 3] - b.pts[i * 3];
  let y = b.pts[(i + 1) * 3 + 1] - b.pts[i * 3 + 1];
  let z = b.pts[(i + 1) * 3 + 2] - b.pts[i * 3 + 2];
  const l = Math.hypot(x, y, z) || 1;
  x /= l;
  y /= l;
  z /= l;
  out[0] = x;
  out[1] = y;
  out[2] = z;
  return out;
}

function growBranches(rng: Rng): Branch[] {
  const branches: Branch[] = [];
  const slots = getSlots();

  // 1. A branch for every ornament slot: the hook sits just under it.
  for (const s of slots) {
    const R = silhouetteRadius(s.y);
    const length = Math.max(s.radius + 0.24, R * rng.range(1.0, 1.1));
    const bend = rng.jitter(0.22);
    const pitch = rng.range(0.1, 0.22);
    const tipLift = rng.range(0.05, 0.16);
    const originY = s.y + 0.12 + 0.06 * s.radius;
    const u = s.radius / length;
    const lift = Math.max(0, u - 0.62);
    const target = s.y + 0.045;
    const droop = (originY + pitch * s.radius + tipLift * lift * lift * length - target) / (s.radius * s.radius);
    branches.push(sampleBranch({ angle: s.angle - bend * u * u, originY, length, pitch, droop, bend, tipLift }));
  }

  // 2. Fillers between and around the rows, for a full, layered silhouette.
  const fillerCount = 230;
  for (let i = 0; i < fillerCount; i++) {
    const t = Math.pow(rng.next(), 0.85);
    const y = TREE.foliageBase + 0.02 + t * (4.55 - TREE.foliageBase);
    const R = silhouetteRadius(y);
    const length = R * rng.range(0.82, 1.08) + 0.05;
    const pitch = rng.range(0.06, 0.26);
    const drop = rng.range(0.12, 0.3) * length;
    branches.push(
      sampleBranch({
        angle: rng.next() * Math.PI * 2,
        originY: y,
        length,
        pitch,
        droop: (pitch * length + drop) / (length * length),
        bend: rng.jitter(0.3),
        tipLift: rng.range(0.04, 0.14),
      }),
    );
  }

  // 3. A sweeping skirt of long, low boughs.
  for (let i = 0; i < 18; i++) {
    const y = TREE.foliageBase + rng.range(0.02, 0.2);
    const length = TREE.baseRadius * rng.range(1.0, 1.12);
    branches.push(
      sampleBranch({
        angle: (i / 18) * Math.PI * 2 + rng.jitter(0.15),
        originY: y + 0.12,
        length,
        pitch: 0.04,
        droop: (0.04 * length + 0.38) / (length * length),
        bend: rng.jitter(0.2),
        tipLift: 0.12,
      }),
    );
  }

  // 4. The crown: short, upswept shoots and a leader.
  for (let i = 0; i < 34; i++) {
    const y = rng.range(4.35, 4.9);
    const R = silhouetteRadius(y);
    const length = R + rng.range(0.08, 0.16);
    branches.push(
      sampleBranch(
        {
          angle: rng.next() * Math.PI * 2,
          originY: y,
          length,
          pitch: rng.range(0.45, 0.85),
          droop: rng.range(0.1, 0.5),
          bend: rng.jitter(0.2),
          tipLift: 0,
        },
        0.05,
      ),
    );
  }
  const leader: number[] = [];
  for (let y = 4.4; y <= TREE.foliageTop + 0.04; y += 0.05) leader.push(rng.jitter(0.004), y, rng.jitter(0.004));
  branches.push({ pts: leader, length: TREE.foliageTop - 4.4, y: 4.4 });

  return branches;
}

function placeLights(rng: Rng, branches: Branch[], count: number): Lights {
  const position = new Float32Array(count * 3);
  const phase = new Float32Array(count);
  const height = new Float32Array(count);
  const palette = new Uint8Array(count);
  const weights = branches.map((b) => b.length);
  const total = weights.reduce((a, b) => a + b, 0);
  const p = [0, 0, 0];
  const placed: number[] = [];

  let i = 0;
  let guard = 0;
  while (i < count && guard++ < count * 40) {
    // Weighted pick so long branches carry more lights.
    let r = rng.next() * total;
    let b = 0;
    while (r > weights[b] && b < weights.length - 1) r -= weights[b++];
    const branch = branches[b];
    pointAt(branch, rng.range(0.5, 0.98), p);
    const radial = Math.hypot(p[0], p[2]) || 1;
    const out = 0.03;
    const x = p[0] + (p[0] / radial) * out;
    const y = p[1] + 0.02;
    const z = p[2] + (p[2] / radial) * out;
    // Keep a little breathing room between bulbs.
    let ok = true;
    for (let k = 0; k < placed.length; k += 3) {
      const dx = placed[k] - x;
      const dy = placed[k + 1] - y;
      const dz = placed[k + 2] - z;
      if (dx * dx + dy * dy + dz * dz < 0.018) {
        ok = false;
        break;
      }
    }
    if (!ok) continue;
    placed.push(x, y, z);
    position.set([x, y, z], i * 3);
    phase[i] = rng.next() * Math.PI * 2;
    height[i] = Math.min(1, Math.max(0, (y - TREE.foliageBase) / (TREE.foliageTop - TREE.foliageBase)));
    palette[i] = rng.int(0, 3);
    i++;
  }

  const order = Array.from({ length: i }, (_, k) => k);
  for (let k = order.length - 1; k > 0; k--) {
    const j = Math.floor(rng.next() * (k + 1));
    [order[k], order[j]] = [order[j], order[k]];
  }
  const rank = new Uint16Array(i);
  order.forEach((lightIndex, r) => (rank[lightIndex] = r));

  return { count: i, position: position.subarray(0, i * 3), phase: phase.subarray(0, i), rank, height: height.subarray(0, i), palette: palette.subarray(0, i) };
}

/** Spatial hash for "how much light reaches this tuft". */
function lightGrid(lights: Lights, cell: number) {
  const map = new Map<string, number[]>();
  for (let i = 0; i < lights.count; i++) {
    const key = `${Math.floor(lights.position[i * 3] / cell)},${Math.floor(lights.position[i * 3 + 1] / cell)},${Math.floor(lights.position[i * 3 + 2] / cell)}`;
    const list = map.get(key);
    if (list) list.push(i);
    else map.set(key, [i]);
  }
  return (x: number, y: number, z: number, radius: number) => {
    const cx = Math.floor(x / cell);
    const cy = Math.floor(y / cell);
    const cz = Math.floor(z / cell);
    let sum = 0;
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++)
        for (let c = -1; c <= 1; c++) {
          const list = map.get(`${cx + a},${cy + b},${cz + c}`);
          if (!list) continue;
          for (const i of list) {
            const d = Math.hypot(lights.position[i * 3] - x, lights.position[i * 3 + 1] - y, lights.position[i * 3 + 2] - z);
            if (d < radius) sum += (1 - d / radius) ** 2;
          }
        }
    return Math.min(1.4, sum);
  };
}

function growTufts(rng: Rng, branches: Branch[], lights: Lights, density: number): Tufts {
  const center: number[] = [];
  const tangent: number[] = [];
  const size: number[] = [];
  const ao: number[] = [];
  const snow: number[] = [];
  const glow: number[] = [];
  const roll: number[] = [];
  const shade: number[] = [];
  const glowAt = lightGrid(lights, 0.45);
  const p = [0, 0, 0];
  const t = [0, 0, 0];

  const push = (x: number, y: number, z: number, tx: number, ty: number, tz: number, len: number, tip: number) => {
    const R = Math.max(0.12, silhouetteRadius(y));
    const radial = Math.hypot(x, z);
    const q = Math.min(1.2, radial / R);
    const depth = Math.min(1, Math.max(0, (q - 0.22) / 0.75));
    center.push(x, y, z);
    tangent.push(tx, ty, tz);
    size.push(len);
    ao.push(Math.min(1, depth * 0.85 + tip * 0.25));
    snow.push(q > 0.72 && rng.next() < 0.42 ? rng.range(0.5, 1) : 0);
    glow.push(glowAt(x, y, z, 0.42));
    roll.push(rng.jitter(0.45));
    shade.push(rng.jitter(1));
  };

  const spacing = 0.062 / density;
  const twigSpacing = 0.085 / Math.sqrt(density);

  for (const b of branches) {
    const heightScale = 1 - 0.38 * Math.min(1, Math.max(0, (b.y - 0.5) / 4.4));
    const tuftLen = 0.235 * heightScale;
    const isLeader = b.pts.length > 2 && Math.abs(b.pts[0]) < 0.01 && Math.abs(b.pts[3]) < 0.01 && b.pts[4] > b.pts[1];

    // Tufts along the branch itself.
    for (let d = 0.12 * b.length; d <= b.length; d += spacing * (isLeader ? 0.7 : 1)) {
      const u = d / b.length;
      pointAt(b, u, p);
      tangentAt(b, u, t);
      push(p[0], p[1], p[2], t[0], t[1], t[2], tuftLen * (0.85 + 0.25 * u), u);
    }
    if (isLeader) continue;

    // Alternating twigs.
    let side = rng.next() < 0.5 ? 1 : -1;
    for (let d = 0.2 * b.length; d < b.length * 0.94; d += twigSpacing) {
      const u = d / b.length;
      pointAt(b, u, p);
      tangentAt(b, u, t);
      // Horizontal perpendicular to the branch.
      let sx = t[2];
      let sz = -t[0];
      const sl = Math.hypot(sx, sz) || 1;
      sx /= sl;
      sz /= sl;
      const spread = rng.range(0.7, 1.05);
      const cs = Math.cos(spread);
      const sn = Math.sin(spread) * side;
      let dx = t[0] * cs + sx * sn;
      let dy = t[1] * cs - rng.range(0.02, 0.12);
      let dz = t[2] * cs + sz * sn;
      const dl = Math.hypot(dx, dy, dz) || 1;
      dx /= dl;
      dy /= dl;
      dz /= dl;
      const twigLen = (0.14 + 0.24 * (1 - u)) * heightScale * rng.range(0.85, 1.15);
      const steps = Math.max(1, Math.round(twigLen / (0.075 / Math.sqrt(density))));
      for (let k = 1; k <= steps; k++) {
        const f = (k / steps) * twigLen;
        push(p[0] + dx * f, p[1] + dy * f - 0.04 * (f / twigLen) ** 2, p[2] + dz * f, dx, dy - 0.05, dz, tuftLen * 0.92, 0.6 + 0.4 * (k / steps));
      }
      side = -side;
    }
  }

  const count = size.length;
  return {
    count,
    center: Float32Array.from(center),
    tangent: Float32Array.from(tangent),
    size: Float32Array.from(size),
    ao: Float32Array.from(ao),
    snow: Float32Array.from(snow),
    glow: Float32Array.from(glow),
    roll: Float32Array.from(roll),
    shade: Float32Array.from(shade),
  };
}

function drapeGarland(spacing: number): Float32Array {
  const pts: number[] = [];
  const turns = 4.3;
  const y0 = 0.72;
  const y1 = 4.35;
  const swags = 7; // swags per turn
  const samples = 4000;
  let lastX = NaN;
  let lastY = 0;
  let lastZ = 0;
  for (let i = 0; i <= samples; i++) {
    const u = i / samples;
    const y = y0 + (y1 - y0) * u;
    const theta = u * turns * Math.PI * 2 + 0.6;
    const R = silhouetteRadius(y);
    const swagPhase = (u * turns * swags) % 1;
    const sag = Math.sin(Math.PI * swagPhase) * (0.06 + 0.07 * (R / TREE.baseRadius));
    const r = R * 0.94 + 0.03 - Math.sin(Math.PI * swagPhase) * 0.05;
    const x = Math.sin(theta) * r;
    const z = Math.cos(theta) * r;
    const yy = y - sag;
    if (Number.isNaN(lastX) || Math.hypot(x - lastX, yy - lastY, z - lastZ) >= spacing) {
      pts.push(x, yy, z);
      lastX = x;
      lastY = yy;
      lastZ = z;
    }
  }
  return Float32Array.from(pts);
}

const cache = new Map<string, TreeModel>();

export function generateTree(detail: TreeDetail): TreeModel {
  const key = `${detail.foliage}:${detail.lights}:${detail.garlandSpacing}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const branches = growBranches(createRng(1224));
  const lights = placeLights(createRng(77), branches, detail.lights);
  const tufts = growTufts(createRng(5150), branches, lights, detail.foliage);
  const garland = drapeGarland(detail.garlandSpacing);
  const model = { branches, tufts, lights, garland };
  cache.set(key, model);
  return model;
}
