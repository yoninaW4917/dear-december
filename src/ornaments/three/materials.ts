import * as THREE from 'three';
import type { ColorKey, FinishKey } from '../../types';
import { ACCENT, COLORS } from '../palette';

const cache = new Map<string, THREE.Material>();

function cached<T extends THREE.Material>(key: string, make: () => T): T {
  let m = cache.get(key) as T | undefined;
  if (!m) {
    m = make();
    m.name = key;
    cache.set(key, m);
  }
  return m;
}

let glitterNormal: THREE.DataTexture | null = null;
/** Random micro-normals: each texel catches the light at a different angle. */
function getGlitterNormal(): THREE.DataTexture {
  if (glitterNormal) return glitterNormal;
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < size * size; i++) {
    const strong = rand() < 0.35;
    const x = (rand() * 2 - 1) * (strong ? 0.85 : 0.25);
    const y = (rand() * 2 - 1) * (strong ? 0.85 : 0.25);
    const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
    data[i * 4] = (x * 0.5 + 0.5) * 255;
    data[i * 4 + 1] = (y * 0.5 + 0.5) * 255;
    data[i * 4 + 2] = z * 255;
    data[i * 4 + 3] = 255;
  }
  glitterNormal = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  glitterNormal.wrapS = glitterNormal.wrapT = THREE.RepeatWrapping;
  glitterNormal.repeat.set(6, 6);
  glitterNormal.magFilter = THREE.NearestFilter;
  glitterNormal.needsUpdate = true;
  return glitterNormal;
}

/** The main ornament material for a colour + finish. */
export function bodyMaterial(color: ColorKey, finish: FinishKey, opts: { vertexColors?: boolean } = {}): THREE.Material {
  const key = `body:${color}:${finish}:${opts.vertexColors ? 'vc' : ''}`;
  return cached(key, () => {
    const spec = COLORS[color];
    const base = new THREE.Color(opts.vertexColors ? '#ffffff' : spec.base);
    const vertexColors = !!opts.vertexColors;
    switch (finish) {
      case 'glass':
        return new THREE.MeshPhysicalMaterial({
          color: base,
          vertexColors,
          metalness: 0.1,
          roughness: 0.06,
          clearcoat: 1,
          clearcoatRoughness: 0.03,
          envMapIntensity: 1.7,
          specularIntensity: 1,
        });
      case 'satin':
        return new THREE.MeshPhysicalMaterial({
          color: base,
          vertexColors,
          metalness: 0.05,
          roughness: 0.45,
          clearcoat: 0.25,
          clearcoatRoughness: 0.5,
          envMapIntensity: 1.1,
        });
      case 'metallic':
        return new THREE.MeshStandardMaterial({
          color: base.clone().lerp(new THREE.Color(spec.light), 0.15),
          vertexColors,
          metalness: 1,
          roughness: 0.2,
          envMapIntensity: 1.6,
        });
      case 'glitter':
        return new THREE.MeshStandardMaterial({
          color: base,
          vertexColors,
          metalness: 0.75,
          roughness: 0.32,
          normalMap: getGlitterNormal(),
          normalScale: new THREE.Vector2(0.9, 0.9),
          envMapIntensity: 1.7,
        });
      case 'velvet':
        return new THREE.MeshPhysicalMaterial({
          color: base.clone().multiplyScalar(0.82),
          vertexColors,
          metalness: 0,
          roughness: 0.95,
          sheen: 1,
          sheenRoughness: 0.32,
          sheenColor: new THREE.Color(spec.light),
          envMapIntensity: 0.7,
        });
      case 'pearl':
        return new THREE.MeshPhysicalMaterial({
          color: base,
          vertexColors,
          metalness: 0.05,
          roughness: 0.22,
          clearcoat: 0.7,
          clearcoatRoughness: 0.15,
          iridescence: 0.9,
          iridescenceIOR: 1.5,
          iridescenceThicknessMinimum: 180,
          iridescenceThicknessMaximum: 520,
          sheen: 0.4,
          sheenColor: new THREE.Color('#ffe9f0'),
          envMapIntensity: 1.3,
        });
    }
  });
}

export const MATERIALS = {
  gold: () =>
    cached('gold', () => new THREE.MeshStandardMaterial({ color: ACCENT.gold, metalness: 1, roughness: 0.24, envMapIntensity: 1.5 })),
  ivory: () => cached('ivory', () => new THREE.MeshPhysicalMaterial({ color: ACCENT.ivory, roughness: 0.55, sheen: 0.4, sheenColor: new THREE.Color('#fff') })),
  ivoryFuzz: () =>
    cached('ivoryFuzz', () => new THREE.MeshPhysicalMaterial({ color: '#f1e9da', roughness: 1, sheen: 1, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ffffff') })),
  ink: () => cached('ink', () => new THREE.MeshStandardMaterial({ color: ACCENT.ink, roughness: 0.25, metalness: 0.1 })),
  ginger: () => cached('ginger', () => new THREE.MeshStandardMaterial({ color: ACCENT.ginger, roughness: 0.85 })),
  gingerDeep: () => cached('gingerDeep', () => new THREE.MeshStandardMaterial({ color: ACCENT.gingerDeep, roughness: 0.8 })),
  icing: () => cached('icing', () => new THREE.MeshStandardMaterial({ color: '#fbf6ec', roughness: 0.6 })),
  window: () =>
    cached('window', () => new THREE.MeshBasicMaterial({ color: new THREE.Color(ACCENT.window).multiplyScalar(2.2), toneMapped: false })),
  flame: () => cached('flame', () => new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb54a').multiplyScalar(5), toneMapped: false })),
  wood: () => cached('wood', () => new THREE.MeshStandardMaterial({ color: ACCENT.wood, roughness: 0.8 })),
  snow: () => cached('snow', () => new THREE.MeshStandardMaterial({ color: '#f4f7fb', roughness: 0.9 })),
  pine: () => cached('pine', () => new THREE.MeshStandardMaterial({ color: COLORS.evergreen.base, roughness: 0.7 })),
  pearlDot: () =>
    cached(
      'pearlDot',
      () =>
        new THREE.MeshPhysicalMaterial({
          color: '#f3ece0',
          roughness: 0.2,
          clearcoat: 0.8,
          iridescence: 0.8,
          iridescenceThicknessMinimum: 200,
          iridescenceThicknessMaximum: 500,
          envMapIntensity: 1.3,
        }),
    ),
  globe: () =>
    cached(
      'globe',
      () =>
        new THREE.MeshPhysicalMaterial({
          color: '#eaf2f8',
          roughness: 0.02,
          metalness: 0,
          transparent: true,
          opacity: 0.22,
          clearcoat: 1,
          envMapIntensity: 2.2,
          depthWrite: false,
        }),
    ),
  lanternGlass: () =>
    cached(
      'lanternGlass',
      () =>
        new THREE.MeshPhysicalMaterial({
          color: '#ffe2a8',
          roughness: 0.05,
          transparent: true,
          opacity: 0.18,
          envMapIntensity: 1.5,
          depthWrite: false,
        }),
    ),
  accent: (color: ColorKey) =>
    cached(`accent:${color}`, () => new THREE.MeshPhysicalMaterial({ color: COLORS[color].base, roughness: 0.4, clearcoat: 0.4 })),
  accentLight: (color: ColorKey) =>
    cached(
      `accentLight:${color}`,
      () => new THREE.MeshPhysicalMaterial({ color: COLORS[color].light, roughness: 0.95, sheen: 1, sheenRoughness: 0.4, sheenColor: new THREE.Color('#ffffff') }),
    ),
  deep: (color: ColorKey) => cached(`deep:${color}`, () => new THREE.MeshStandardMaterial({ color: COLORS[color].deep, roughness: 0.6, metalness: 0.3 })),
};
