/**
 * Shared silhouettes and lathe profiles, in illustration units: the hang point
 * is (0, 0), y grows downward, 100 units ≈ one ornament height. The SVG art
 * draws these directly; the 3D builders extrude / lathe the same data.
 */

export type Profile = readonly (readonly [number, number])[];

/** Mirror a lathe profile [r, y] into a closed SVG path. */
export function profileToPath(profile: Profile): string {
  const right = profile.map(([r, y]) => `${r.toFixed(2)},${y.toFixed(2)}`);
  const left = [...profile].reverse().map(([r, y]) => `${(-r).toFixed(2)},${y.toFixed(2)}`);
  return `M${right.join(' L')} L${left.join(' L')} Z`;
}

/** Catmull-Rom smoothing of a profile, so lathes and outlines read as curves. */
export function smoothProfile(profile: Profile, samples = 6): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < profile.length - 1; i++) {
    const p0 = profile[Math.max(0, i - 1)];
    const p1 = profile[i];
    const p2 = profile[i + 1];
    const p3 = profile[Math.min(profile.length - 1, i + 2)];
    for (let s = 0; s < samples; s++) {
      const t = s / samples;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([Math.max(0, f(p0[0], p1[0], p2[0], p3[0])), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push([...profile[profile.length - 1]] as [number, number]);
  return out;
}

export const PROFILES = {
  teardrop: [[0, 15], [8, 16.5], [16, 22], [24, 31], [28.5, 41], [29, 50], [26.5, 59], [21.5, 70], [15.5, 82], [9.5, 95], [4.5, 108], [0, 121]],
  bell: [[0, 17], [6, 17.5], [10, 21], [12.5, 28], [14, 38], [16, 50], [20, 60], [27, 68], [34, 74.5], [36, 78], [34, 80.5], [0, 80.5]],
  mushroomCap: [[0, 13], [12, 14.5], [24, 19], [32.5, 27], [37, 36], [37.5, 42], [33, 46], [22, 46.5], [0, 47]],
  mushroomStem: [[0, 45], [10, 45], [11, 55], [12, 66], [13.5, 78], [14.5, 87], [12, 92], [0, 93]],
  acornNut: [[0, 40], [22, 41], [27, 50], [27.5, 61], [24, 73], [17.5, 85], [9, 95], [3, 100], [0, 101]],
  acornCap: [[0, 15], [4, 15.5], [5, 21], [14, 24.5], [25, 30], [31, 38], [31, 43], [26, 46], [0, 46]],
  balloon: [[0, 11], [15, 12.5], [28, 19], [36.5, 30], [39.5, 43], [37.5, 56], [31, 68], [22, 78], [14, 84.5], [10, 87.5], [0, 88]],
  finial: [[0, 0], [5, 2], [8, 8], [6, 14], [10, 22], [16, 34], [15, 46], [8, 56], [5, 66], [3.5, 82], [2, 100], [0, 118]],
} as const satisfies Record<string, Profile>;

/** Points of an n-pointed star, centred on (cx, cy). */
export function starPoints(cx: number, cy: number, outer: number, inner: number, points = 5, rotation = -Math.PI / 2): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = rotation + (i * Math.PI) / points;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

export const pointsToPath = (pts: readonly (readonly [number, number])[]) =>
  `M${pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' L')} Z`;

/** A crescent: the part of circle A that is outside circle B, as a polygon. */
export function crescentPoints(): [number, number][] {
  const A = { x: 0, y: 55, r: 42 };
  const B = { x: 17, y: 44, r: 35 };
  const outsideB = (x: number, y: number) => Math.hypot(x - B.x, y - B.y) >= B.r;
  const insideA = (x: number, y: number) => Math.hypot(x - A.x, y - A.y) <= A.r + 1e-6;
  const outer: [number, number][] = [];
  const inner: [number, number][] = [];
  const n = 160;
  // Walk circle A, keeping points outside B; start where it crosses so the run is contiguous.
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    const x = A.x + Math.cos(a) * A.r;
    const y = A.y + Math.sin(a) * A.r;
    if (outsideB(x, y)) outer.push([x, y]);
  }
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    const x = B.x + Math.cos(a) * B.r;
    const y = B.y + Math.sin(a) * B.r;
    if (insideA(x, y)) inner.push([x, y]);
  }
  // Order: outer arc counter-clockwise from the top tip round the left to the
  // bottom tip, then the inner arc back up.
  const start = outer.findIndex((_, i) => {
    const prev = outer[(i - 1 + outer.length) % outer.length];
    return Math.hypot(prev[0] - outer[i][0], prev[1] - outer[i][1]) > 5;
  });
  const ordered = start > 0 ? [...outer.slice(start), ...outer.slice(0, start)] : outer;
  const innerStart = inner.findIndex((_, i) => {
    const prev = inner[(i - 1 + inner.length) % inner.length];
    return Math.hypot(prev[0] - inner[i][0], prev[1] - inner[i][1]) > 5;
  });
  const innerOrdered = innerStart > 0 ? [...inner.slice(innerStart), ...inner.slice(0, innerStart)] : inner;
  return [...ordered, ...innerOrdered.reverse()];
}

export const PATHS = {
  heart:
    'M0,98 C-12,87 -46,64 -46,39 C-46,22 -34,12 -21.5,12 C-11,12 -3.5,18.5 0,27 C3.5,18.5 11,12 21.5,12 C34,12 46,22 46,39 C46,64 12,87 0,98 Z',
  cat:
    'M0,23 C-4,22.5 -8,22 -11,23.5 L-17,7 L-20,28 C-24,36 -22,46 -14,50.5 C-25,58 -30,77 -27.5,91 C-26.5,99 -18,102.5 -8,102.5 L13,102.5 C22,102.5 28.5,99.5 30,94 C37,99 47.5,96 47,86 C46.5,79 40,77.5 38.5,82 C38,85.5 35,86.5 32.5,83.5 C30.5,71 24.5,57 14,50.5 C22,46 24,36 20,28 L17,7 L11,23.5 C8,22 4,22.5 0,23 Z',
  horse:
    'M-17,43 C-22,36 -26,29 -28,22 L-37,24.5 C-43,25.5 -46.5,21.5 -44,18 L-36,9 C-33.5,5.5 -30,3.5 -27,5 L-26,0.5 L-21.5,4.5 C-15.5,8.5 -11.5,18.5 -9.5,30 L21,31.5 C29.5,31.5 34,35 36,39.5 C44,37.5 49,44 46.5,53 C44,50.5 40.5,49 38,49.5 C38,53 36,56.5 32,58.5 L34.5,80 L28,80 L24,61 L-7,61 L-13.5,80 L-20,80 L-18.5,58.5 C-22.5,54 -22.5,48 -17,43 Z',
  horseSaddle: 'M-4,30.5 C2,27 12,27 18,31 L17,41 C10,43 2,43 -3,41 Z',
  rocker: 'M-47,76 C-30,90 30,90 47,76 L47.5,82 C30,97 -30,97 -47.5,82 Z',
  stocking:
    'M-15,20 L15,20 L15,60 C15,70 22,74.5 31,77 C44,80.5 45.5,99 30.5,100.5 L-1,100.5 C-17,100.5 -23,89 -19,77 L-15,64 Z',
  stockingCuff: 'M-19,6 L19,6 C21.5,6 22.5,7.5 22.5,10 L22.5,23 C22.5,25.5 21.5,27 19,27 L-19,27 C-21.5,27 -22.5,25.5 -22.5,23 L-22.5,10 C-22.5,7.5 -21.5,6 -19,6 Z',
  stockingToe: 'M24,78.5 C38,80 44,92 34,99 C30,100.5 27,100.5 24,100.5 C19,96 18.5,84 24,78.5 Z',
  mitten:
    'M-19,28 L23,28 L24,50 C31,46.5 38.5,48 39.5,56 C40.5,63 33.5,69 25,72 C23.5,90 14,100.5 1.5,100.5 C-12,100.5 -21,91 -21,76 Z',
  mittenCuff: 'M-21,8 L25,8 C27,8 28,9.5 28,11.5 L28,27 C28,29 27,30.5 25,30.5 L-21,30.5 C-23,30.5 -24,29 -24,27 L-24,11.5 C-24,9.5 -23,8 -21,8 Z',
  mittenHeart: 'M2,80 C-2,76.5 -9,72 -9,66.5 C-9,63 -6.5,61 -3.8,61 C-1.5,61 0.5,62.5 2,64.5 C3.5,62.5 5.5,61 7.8,61 C10.5,61 13,63 13,66.5 C13,72 6,76.5 2,80 Z',
  bowLoopLeft: 'M-3,40 C-14,26 -40,20 -44,33 C-47,44 -32,52 -3,46 Z',
  bowLoopRight: 'M3,40 C14,26 40,20 44,33 C47,44 32,52 3,46 Z',
  bowTailLeft: 'M-3,45 C-10,58 -20,78 -27,96 L-17,91 L-12,99 C-6,80 -1,62 3,47 Z',
  bowTailRight: 'M3,45 C10,58 20,78 27,96 L17,91 L12,99 C6,80 1,62 -3,47 Z',
} as const;
