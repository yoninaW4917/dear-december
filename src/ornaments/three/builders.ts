/**
 * Procedural 3D ornaments. Every builder works in illustration units (hang
 * point at the origin, y down, ~100 units tall) so the 3D models line up with
 * the SVG art, then `finalize` converts to model units and merges meshes by
 * material to keep draw calls low.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import type { ColorKey, FinishKey, OrnamentKind } from '../../types';
import { COLORS } from '../palette';
import { crescentPoints, PATHS, PROFILES, smoothProfile, starPoints, type Profile } from '../shapes';
import { bodyMaterial, MATERIALS } from './materials';

/** Illustration units → model units. */
export const U = 0.01;

type Mat = THREE.Material;
const v3 = (x: number, y: number, z = 0) => new THREE.Vector3(x * U, -y * U, z * U);

function mesh(geometry: THREE.BufferGeometry, material: Mat, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material);
  m.position.copy(v3(x, y, z));
  return m;
}

/** Lathe from an [r, y] profile in illustration units. */
function lathe(profile: Profile, segments = 40, smooth = true): THREE.LatheGeometry {
  const pts = (smooth ? smoothProfile(profile, 5) : profile).map(([r, y]) => new THREE.Vector2(Math.max(0.0001, r) * U, -y * U));
  return new THREE.LatheGeometry(pts, segments);
}

const svgLoader = new SVGLoader();
const shapeCache = new Map<string, THREE.Shape[]>();
function shapesFromPath(d: string): THREE.Shape[] {
  let shapes = shapeCache.get(d);
  if (!shapes) {
    const data = svgLoader.parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${d}"/></svg>`);
    shapes = data.paths.flatMap((p) => p.toShapes());
    shapeCache.set(d, shapes);
  }
  return shapes;
}

function shapeFromPoints(points: readonly (readonly [number, number])[]): THREE.Shape {
  return new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
}

/**
 * Extrude a silhouette (illustration units, y down) into a puffy, bevelled
 * solid centred on z = 0. The double flip keeps triangle winding intact.
 */
function extrude(shapes: THREE.Shape | THREE.Shape[], depth: number, bevel: number, z = 0): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(shapes, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel * 0.8,
    bevelSegments: 4,
    curveSegments: 18,
  });
  geo.translate(0, 0, -depth / 2 + z);
  geo.scale(U, -U, -U);
  return geo;
}

function loop(y: number): THREE.Mesh {
  return mesh(new THREE.TorusGeometry(4.6 * U, 0.85 * U, 8, 24), MATERIALS.gold(), 0, y);
}

function cap(y: number, width = 15, height = 8): THREE.Mesh[] {
  const w = width / 2;
  const profile: Profile = [
    [0, 0],
    [w * 0.92, 0],
    [w, 1],
    [w, height * 0.38],
    [w * 0.9, height * 0.48],
    [w, height * 0.58],
    [w, height],
    [0, height + 0.4],
  ];
  return [mesh(lathe(profile, 28, false), MATERIALS.gold(), 0, y), loop(y - 6.5)];
}

function sphere(r: number, w = 32, h = 22) {
  return new THREE.SphereGeometry(r * U, w, h);
}

function box(w: number, h: number, d: number) {
  return new THREE.BoxGeometry(w * U, h * U, d * U);
}

function cylinder(rTop: number, rBottom: number, h: number, segments = 28) {
  return new THREE.CylinderGeometry(rTop * U, rBottom * U, h * U, segments);
}

/** A small bow made of two flattened loops and a knot. */
function bow(material: Mat, x: number, y: number, z: number, scale = 1): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(6 * U * scale, 2 * U * scale, 8, 20), material);
    t.position.copy(v3(x + side * 6 * scale, y - 1.5 * scale, z));
    t.scale.set(1, 0.6, 0.55);
    t.rotation.z = side * 0.35;
    out.push(t);
  }
  out.push(mesh(sphere(2.6 * scale, 12, 10), material, x, y, z));
  return out;
}

// ─── Builders ────────────────────────────────────────────────────────────────

type Builder = (body: Mat, color: ColorKey, finish: FinishKey) => THREE.Object3D[];

const BUILDERS: Record<OrnamentKind, Builder> = {
  'glass-bauble': (body) => [mesh(sphere(40, 48, 32), body, 0, 56), ...cap(10)],

  'ribbed-bauble': (body) => {
    const g = sphere(40, 64, 36);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const p = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      const phi = Math.atan2(p.z, p.x);
      const lat = Math.abs(p.y) / (40 * U);
      const k = 1 + 0.045 * Math.cos(14 * phi) * (1 - lat * lat);
      p.set(p.x * k, p.y * 0.93, p.z * k);
      pos.setXYZ(i, p.x, p.y, p.z);
    }
    g.computeVertexNormals();
    return [mesh(g, body, 0, 55), ...cap(11, 14)];
  },

  teardrop: (body) => {
    const g = lathe(PROFILES.teardrop, 48);
    // A gentle twist of flutes down the drop.
    const pos = g.attributes.position as THREE.BufferAttribute;
    const p = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      const phi = Math.atan2(p.z, p.x) + p.y * 6;
      const k = 1 + 0.06 * Math.cos(8 * phi);
      pos.setXYZ(i, p.x * k, p.y, p.z * k);
    }
    g.computeVertexNormals();
    return [mesh(g, body), ...cap(9, 12, 7)];
  },

  'golden-star': (body) => {
    const pts = starPoints(0, 0, 46, 19);
    const depth = 11;
    const positions: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      positions.push(0, 0, depth, a[0], -a[1], 0, b[0], -b[1], 0);
      positions.push(0, 0, -depth, b[0], -b[1], 0, a[0], -a[1], 0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions.map((v) => v * U), 3));
    g.computeVertexNormals();
    return [mesh(g, body, 0, 54), loop(4.5)];
  },

  'velvet-bow': (body) => [
    mesh(extrude(shapesFromPath(PATHS.bowLoopLeft), 9, 3.5), body),
    mesh(extrude(shapesFromPath(PATHS.bowLoopRight), 9, 3.5), body),
    mesh(extrude(shapesFromPath(PATHS.bowTailLeft), 3, 1.2, -3), body),
    mesh(extrude(shapesFromPath(PATHS.bowTailRight), 3, 1.2, -3), body),
    (() => {
      const k = mesh(sphere(8, 20, 14), body, 0, 42.5, 2);
      k.scale.set(1, 0.95, 0.75);
      return k;
    })(),
    mesh(cylinder(0.8, 0.8, 8, 6), MATERIALS.gold(), 0, 36),
    loop(30),
  ],

  snowflake: (body) => {
    const parts: THREE.BufferGeometry[] = [];
    const add = (g: THREE.BufferGeometry, x: number, y: number, rot: number) => {
      g.rotateZ(rot);
      g.translate(x * U, y * U, 0);
      parts.push(g);
    };
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const dir = (d: number) => [Math.sin(a) * d, Math.cos(a) * d] as const;
      const [mx, my] = dir(21);
      add(box(5, 42, 3.4), mx, my, -a);
      for (const [d, len, w] of [
        [22, 13, 3.6],
        [33, 8.5, 3],
      ] as const) {
        for (const side of [-1, 1]) {
          const [bx, by] = dir(d);
          const branchAngle = -a + side * (Math.PI / 4);
          const off = len / 2;
          add(box(w, len, 2.8), bx + Math.sin(a + side * (Math.PI / 4)) * off, by + Math.cos(a + side * (Math.PI / 4)) * off, branchAngle);
        }
      }
    }
    const hex = new THREE.CylinderGeometry(8 * U, 8 * U, 4 * U, 6);
    hex.rotateX(Math.PI / 2);
    parts.push(hex);
    const merged = mergeGeometries(parts.map((g) => g.toNonIndexed()));
    return [mesh(merged, body, 0, 52), loop(5)];
  },

  'crescent-moon': (body) => [mesh(extrude(shapeFromPoints(crescentPoints()), 9, 4.5), body), loop(7)],

  'gingerbread-house': (_body, color) => {
    const roofMat = MATERIALS.accent(color);
    const out: THREE.Object3D[] = [mesh(box(62, 44, 40), MATERIALS.ginger(), 0, 75)];
    for (const side of [-1, 1]) {
      const roof = mesh(box(46, 4.5, 50), roofMat, side * 16, 37);
      roof.rotation.z = side * -0.78;
      out.push(roof);
      const snow = mesh(box(44, 2.5, 48), MATERIALS.icing(), side * 15.2, 35.6);
      snow.rotation.z = side * -0.78;
      snow.position.y += 2.6 * U;
      out.push(snow);
      const trim = mesh(new THREE.CylinderGeometry(1.8 * U, 1.8 * U, 50 * U, 8), MATERIALS.icing(), side * 31.5, 55.5);
      trim.rotation.x = Math.PI / 2;
      out.push(trim);
      for (const z of [-20, 20]) out.push(mesh(cylinder(1.7, 1.7, 44, 8), MATERIALS.icing(), side * 31, 75, z));
    }
    // Gable fronts
    for (const z of [-20.2, 20.2]) {
      const gable = new THREE.Shape([new THREE.Vector2(-31, 53), new THREE.Vector2(0, 22), new THREE.Vector2(31, 53)]);
      out.push(mesh(extrude(gable, 1, 0, z), MATERIALS.ginger()));
    }
    out.push(mesh(box(13, 22, 2), MATERIALS.gingerDeep(), 0, 86.5, 20.6));
    out.push(mesh(box(11, 11, 1.5), MATERIALS.window(), -19.5, 69.5, 20.6));
    out.push(mesh(box(11, 11, 1.5), MATERIALS.window(), 19.5, 69.5, 20.6));
    out.push(mesh(box(10, 18, 9), roofMat, 18, 31, -6));
    out.push(mesh(box(12.5, 3.5, 11), MATERIALS.icing(), 18, 22, -6));
    for (let i = 0; i < 7; i++) out.push(mesh(sphere(2.3, 10, 8), MATERIALS.icing(), -27 + i * 9, 97, 20.5));
    out.push(loop(7));
    return out;
  },

  'candy-cane': (body) => {
    const path = new THREE.CurvePath<THREE.Vector3>();
    path.add(new THREE.LineCurve3(v3(-8, 112), v3(-8, 34)));
    path.add(new THREE.CubicBezierCurve3(v3(-8, 34), v3(-8, 12), v3(26, 12), v3(26, 34)));
    path.add(new THREE.LineCurve3(v3(26, 34), v3(26, 40)));
    const g = new THREE.TubeGeometry(path, 160, 6 * U, 20, false);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const colors = new Float32Array(uv.count * 3);
    const stripe = new THREE.Color(); // filled by the caller's colour via vertex colours
    const ivory = new THREE.Color('#f6f0e4');
    const length = path.getLength() / U;
    for (let i = 0; i < uv.count; i++) {
      const s = uv.getX(i) * length;
      const t = uv.getY(i);
      const band = (((s / 11 + t) % 1) + 1) % 1;
      const c = band < 0.42 ? stripe : band > 0.52 && band < 0.58 ? stripe : ivory;
      colors.set([c === stripe ? -1 : c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    // Caps on the open ends.
    const end1 = mesh(sphere(6, 16, 12), body, -8, 112);
    const end2 = mesh(sphere(6, 16, 12), body, 26, 40);
    return [mesh(g, body), end1, end2];
  },

  bell: (body) => [
    mesh(lathe(PROFILES.bell, 48), body),
    mesh(sphere(6, 16, 12), MATERIALS.gold(), 0, 84),
    ...bow(MATERIALS.accent('burgundy'), 0, 15, 0, 1),
    loop(8),
  ],

  'tiny-present': (body, color) => {
    const ribbonMat = color === 'champagne' || color === 'ivory' ? MATERIALS.accent('burgundy') : MATERIALS.gold();
    return [
      mesh(box(60, 56, 56), body, 0, 66),
      mesh(box(10.5, 56.6, 56.6), ribbonMat, 0, 66),
      mesh(box(60.6, 10.5, 56.6), ribbonMat, 0, 66),
      mesh(box(56.6, 10.5, 60.6), ribbonMat, 0, 66),
      ...bow(ribbonMat, 0, 33, 0, 1.25),
      loop(24),
    ];
  },

  heart: (body) => [mesh(extrude(shapesFromPath(PATHS.heart), 14, 7), body), ...cap(14, 10, 7)],

  cat: (body, color) => {
    const eye = color === 'midnight' ? '#e7c66a' : '#5d8a5e';
    const eyeMat = new THREE.MeshStandardMaterial({ color: eye, roughness: 0.2, metalness: 0.2 });
    eyeMat.name = `cat-eye:${eye}`;
    const out: THREE.Object3D[] = [mesh(extrude(shapesFromPath(PATHS.cat), 11, 4), body)];
    for (const x of [-7, 7]) {
      const e = mesh(sphere(3, 12, 10), eyeMat, x, 35, 9.5);
      e.scale.set(0.85, 1.15, 0.45);
      out.push(e);
      const pupil = mesh(sphere(1.1, 8, 8), MATERIALS.ink(), x, 35, 10.8);
      pupil.scale.set(0.7, 2.2, 0.4);
      out.push(pupil);
    }
    out.push(mesh(sphere(1.5, 8, 8), MATERIALS.accent('rose'), 0, 42, 10));
    const collar = mesh(new THREE.TorusGeometry(15 * U, 1.6 * U, 8, 28, Math.PI), MATERIALS.accent('burgundy'), 0, 48, 0);
    collar.rotation.x = -Math.PI / 2 + 0.25;
    collar.rotation.z = Math.PI;
    collar.scale.set(1, 0.8, 1);
    out.push(collar);
    out.push(mesh(sphere(3, 12, 10), MATERIALS.gold(), 0, 57, 8));
    out.push(loop(14));
    return out;
  },

  'teddy-bear': (body, color) => {
    const light = MATERIALS.accentLight(color);
    const out: THREE.Object3D[] = [];
    const ball = (r: number, mat: Mat, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => {
      const m = mesh(sphere(r, 24, 18), mat, x, y, z);
      m.scale.set(sx, sy, sz);
      out.push(m);
      return m;
    };
    ball(20, body, 0, 33, 0);
    for (const s of [-1, 1]) {
      ball(8, body, s * 15, 19, -1, 1, 1, 0.6);
      ball(4.4, light, s * 15, 19.5, 3.2, 1, 1, 0.4);
      const arm = ball(8, body, s * 22, 63, 2, 0.9, 1.6, 0.9);
      arm.rotation.z = s * 0.45;
      ball(10, body, s * 13, 92, 6, 1, 0.8, 1.25);
      ball(5.2, light, s * 13, 93.5, 17.5, 1, 0.9, 0.3);
      ball(2.1, MATERIALS.ink(), s * 7, 29, 17.5);
    }
    ball(23, body, 0, 70, 0, 1, 1.08, 0.88);
    ball(12.5, light, 0, 73, 14, 1, 1.15, 0.5);
    ball(9, light, 0, 39, 16, 1.05, 0.8, 0.7);
    ball(3.3, MATERIALS.ink(), 0, 36, 22.5, 1.1, 0.75, 0.8);
    out.push(...bow(MATERIALS.accent('burgundy'), 0, 51, 17, 0.9));
    out.push(loop(6));
    return out;
  },

  'rocking-horse': (body, color) => {
    const saddleMat = color === 'burgundy' ? MATERIALS.gold() : MATERIALS.accent('burgundy');
    return [
      mesh(extrude(shapesFromPath(PATHS.horse), 10, 3), body),
      mesh(extrude(shapesFromPath(PATHS.rocker), 9, 2), MATERIALS.gold()),
      mesh(extrude(shapesFromPath(PATHS.horseSaddle), 13, 1.5), saddleMat),
      mesh(sphere(1.6, 8, 8), MATERIALS.ink(), -32, 12, 6.5),
      mesh(sphere(1.6, 8, 8), MATERIALS.ink(), -32, 12, -6.5),
      loop(26),
    ];
  },

  envelope: (body, color) => {
    const sealMat = color === 'midnight' || color === 'evergreen' ? MATERIALS.gold() : MATERIALS.accent('burgundy');
    const flap = new THREE.Shape([new THREE.Vector2(-38, 30), new THREE.Vector2(38, 30), new THREE.Vector2(0, 62)]);
    const seal = mesh(cylinder(9.5, 9.5, 3, 28), sealMat, 0, 60, 5.2);
    seal.rotation.x = Math.PI / 2;
    const ring = mesh(new THREE.TorusGeometry(7 * U, 0.9 * U, 8, 28), sealMat, 0, 60, 6.6);
    return [
      mesh(box(76, 54, 5), body, 0, 57),
      mesh(extrude(flap, 1.2, 0.6, 3.2), MATERIALS.accentLight(color === 'ivory' ? 'ivory' : color)),
      seal,
      ring,
      mesh(cylinder(0.7, 0.7, 15, 6), MATERIALS.gold(), 0, 22.5),
      loop(10),
    ];
  },

  pearl: (body) => {
    const out: THREE.Object3D[] = [mesh(sphere(34, 48, 32), body, 0, 52)];
    const dots: THREE.BufferGeometry[] = [];
    const strand = (tiltX: number, tiltZ: number) => {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tiltX, 0, tiltZ));
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI * 2;
        const p = new THREE.Vector3(Math.cos(a) * 35.5, 0, Math.sin(a) * 35.5).applyQuaternion(q);
        const g = sphere(2.4, 8, 6);
        g.translate(p.x * U, (p.y - 52) * U, p.z * U);
        dots.push(g);
      }
    };
    strand(1.15, 0.5);
    strand(1.15, -0.5);
    for (const y of [90, 97, 104]) {
      const g = sphere(2.7, 10, 8);
      g.translate(0, -y * U, 0);
      dots.push(g);
    }
    out.push(new THREE.Mesh(mergeGeometries(dots.map((d) => d.toNonIndexed())), MATERIALS.pearlDot()));
    const drop = mesh(sphere(5.5, 16, 12), MATERIALS.pearlDot(), 0, 112);
    drop.scale.set(1, 1.25, 1);
    out.push(drop, ...cap(12, 13, 7));
    return out;
  },

  'snow-globe': (body) => {
    const out: THREE.Object3D[] = [];
    const globe = mesh(sphere(33, 40, 28), MATERIALS.globe(), 0, 50);
    globe.renderOrder = 2;
    out.push(globe);
    const mound = mesh(sphere(24, 24, 12, ), MATERIALS.snow(), 0, 72);
    mound.scale.set(1, 0.38, 1);
    out.push(mound);
    const tree1 = mesh(new THREE.ConeGeometry(11 * U, 26 * U, 12), MATERIALS.pine(), 0, 50);
    out.push(tree1, mesh(new THREE.ConeGeometry(13 * U, 22 * U, 12), MATERIALS.pine(), 0, 60));
    out.push(mesh(sphere(2.2, 8, 8), MATERIALS.gold(), 0, 36.5));
    const flecks: THREE.BufferGeometry[] = [];
    let seed = 3;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 26; i++) {
      const r = 26 * Math.cbrt(rand());
      const th = rand() * Math.PI * 2;
      const ph = Math.acos(2 * rand() - 1);
      const g = sphere(1.1, 6, 4);
      g.translate(r * Math.sin(ph) * Math.cos(th) * U, -(50 + r * Math.cos(ph) * 0.8) * U, r * Math.sin(ph) * Math.sin(th) * U);
      flecks.push(g);
    }
    out.push(new THREE.Mesh(mergeGeometries(flecks.map((f) => f.toNonIndexed())), MATERIALS.snow()));
    out.push(mesh(cylinder(27, 31, 18, 36), body, 0, 87));
    out.push(mesh(cylinder(29, 29, 4, 36), MATERIALS.gold(), 0, 78.5));
    out.push(mesh(cylinder(31.5, 31.5, 3.5, 36), MATERIALS.gold(), 0, 96));
    out.push(...cap(9, 10, 6));
    return out;
  },

  pinecone: (body) => {
    const scales: THREE.BufferGeometry[] = [];
    const golden = Math.PI * (3 - Math.sqrt(5));
    const n = 78;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const y = 22 + t * 76;
      const r = Math.sin(Math.min(1, (t + 0.08) / 1.02) * Math.PI) * 25 + 3;
      const a = i * golden;
      const g = sphere(8, 10, 8);
      g.scale(1, 0.5, 1.1);
      g.translate(0, 0, 4 * U);
      g.rotateX(0.55 + t * 0.35);
      g.rotateY(a);
      g.translate(Math.sin(a) * r * U, -y * U, Math.cos(a) * r * U);
      scales.push(g);
    }
    const core = mesh(sphere(22, 20, 16), MATERIALS.deep('cocoa'), 0, 60);
    core.scale.set(1, 1.7, 1);
    return [core, new THREE.Mesh(mergeGeometries(scales.map((s) => s.toNonIndexed())), body), ...cap(13, 12, 7)];
  },

  mushroom: (body) => {
    const dots: THREE.BufferGeometry[] = [];
    const spots: [number, number, number][] = [
      [0, 0.9, 3.6], [1.1, 0.55, 3], [2.2, 0.7, 3.8], [3.3, 0.45, 2.8], [4.4, 0.75, 3.3], [5.5, 0.5, 3.1],
      [0.6, 0.25, 2.4], [2.8, 0.2, 2.5], [4.9, 0.22, 2.3], [1.7, 0.95, 2.2],
    ];
    for (const [a, h, r] of spots) {
      // Place on the cap surface (approximate dome).
      const capR = 37 * Math.sin(Math.acos(1 - h));
      const y = 47 - h * 32;
      const g = sphere(r, 10, 8);
      g.scale(1, 0.45, 1);
      g.lookAt(new THREE.Vector3(Math.sin(a), 1.2 - h, Math.cos(a)));
      g.translate(Math.sin(a) * capR * U, -y * U, Math.cos(a) * capR * U);
      dots.push(g);
    }
    return [
      mesh(lathe(PROFILES.mushroomCap, 44), body),
      mesh(lathe(PROFILES.mushroomStem, 32), MATERIALS.ivory()),
      new THREE.Mesh(mergeGeometries(dots.map((d) => d.toNonIndexed())), MATERIALS.icing()),
      loop(7),
    ];
  },

  icicle: (body) => {
    const rings = 90;
    const seg = 12;
    const top = 14;
    const bottom = 124;
    const positions: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i <= rings; i++) {
      const t = i / rings;
      const y = top + (bottom - top) * t;
      const radius = 11 * Math.pow(1 - t, 0.85) + 0.2;
      const twist = t * Math.PI * 2.6;
      for (let j = 0; j < seg; j++) {
        const a = (j / seg) * Math.PI * 2 + twist;
        const rr = radius * (j % 2 === 0 ? 1 : 0.72);
        positions.push(Math.cos(a) * rr * U, -y * U, Math.sin(a) * rr * U);
      }
    }
    for (let i = 0; i < rings; i++)
      for (let j = 0; j < seg; j++) {
        const a = i * seg + j;
        const b = i * seg + ((j + 1) % seg);
        const c = (i + 1) * seg + j;
        const d = (i + 1) * seg + ((j + 1) % seg);
        indices.push(a, c, b, b, c, d);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return [mesh(g, body), mesh(cylinder(11, 11, 2, 12), body, 0, 14), ...cap(7, 12, 7)];
  },

  lantern: (body) => {
    const out: THREE.Object3D[] = [
      mesh(new THREE.ConeGeometry(21 * U, 16 * U, 4, 1), body, 0, 22),
      mesh(sphere(3.2, 12, 10), body, 0, 13),
      mesh(box(44, 5, 44), body, 0, 31.5),
      mesh(box(44, 6, 44), body, 0, 83),
      mesh(box(36, 4, 36), MATERIALS.deep('midnight'), 0, 88),
    ];
    out[0].rotation.y = Math.PI / 4;
    for (const [x, z] of [
      [-18, -18],
      [18, -18],
      [-18, 18],
      [18, 18],
    ])
      out.push(mesh(box(3.2, 47, 3.2), body, x, 57.5, z));
    const glass = mesh(box(34, 46, 34), MATERIALS.lanternGlass(), 0, 57);
    glass.renderOrder = 2;
    out.push(glass);
    out.push(mesh(cylinder(4, 4, 18, 16), MATERIALS.ivory(), 0, 71));
    const flame = mesh(sphere(3.2, 12, 10), MATERIALS.flame(), 0, 57);
    flame.scale.set(1, 1.9, 1);
    out.push(flame);
    out.push(loop(5));
    return out;
  },

  stocking: (body) => [
    mesh(extrude(shapesFromPath(PATHS.stocking), 12, 4.5), body),
    mesh(extrude(shapesFromPath(PATHS.stockingToe), 13, 4.5, 0.6), MATERIALS.ivoryFuzz()),
    mesh(extrude(shapesFromPath(PATHS.stockingCuff), 18, 4), MATERIALS.ivoryFuzz()),
    loop(3),
  ],

  mitten: (body) => [
    mesh(extrude(shapesFromPath(PATHS.mitten), 13, 5), body),
    mesh(extrude(shapesFromPath(PATHS.mittenHeart), 2, 1, 9.5), MATERIALS.ivoryFuzz()),
    mesh(extrude(shapesFromPath(PATHS.mittenCuff), 18, 4), MATERIALS.ivoryFuzz()),
    loop(4),
  ],

  acorn: (body, color) => {
    const capGeo = lathe(PROFILES.acornCap, 40);
    const pos = capGeo.attributes.position as THREE.BufferAttribute;
    const p = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      const phi = Math.atan2(p.z, p.x);
      const k = 1 + 0.05 * Math.max(0, Math.sin(phi * 16) * Math.sin(p.y * 260));
      pos.setXYZ(i, p.x * k, p.y, p.z * k);
    }
    capGeo.computeVertexNormals();
    const stem = mesh(cylinder(1.6, 2.2, 10, 8), MATERIALS.wood(), 2, 11);
    stem.rotation.z = -0.5;
    return [mesh(lathe(PROFILES.acornNut, 40), body), mesh(capGeo, MATERIALS.deep(color)), stem, loop(6)];
  },

  'hot-air-balloon': (body) => {
    const g = lathe(PROFILES.balloon, 48);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const colors = new Float32Array(uv.count * 3);
    for (let i = 0; i < uv.count; i++) colors.set(Math.floor(uv.getX(i) * 12 + 0.25) % 2 === 0 ? [-1, 0, 0] : [0.92, 0.87, 0.78], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const out: THREE.Object3D[] = [mesh(g, body)];
    for (const [x, z] of [
      [-8, -8],
      [8, -8],
      [-8, 8],
      [8, 8],
    ]) {
      const rope = mesh(cylinder(0.4, 0.4, 12, 4), MATERIALS.gold(), x * 0.9, 93, z * 0.9);
      out.push(rope);
    }
    out.push(mesh(cylinder(9, 8, 11, 16), MATERIALS.wood(), 0, 104.5));
    out.push(mesh(new THREE.TorusGeometry(9.3 * U, 1.2 * U, 6, 20), MATERIALS.gold(), 0, 99));
    out[out.length - 1].rotation.x = Math.PI / 2;
    out.push(loop(4));
    return out;
  },
};

/** Kinds whose geometry carries stripe colours in a `color` attribute. */
const VERTEX_COLOURED: Partial<Record<OrnamentKind, true>> = { 'candy-cane': true, 'hot-air-balloon': true };

const KEEP = ['position', 'normal', 'uv'];

function prepare(geometry: THREE.BufferGeometry, matrix: THREE.Matrix4, withColor: boolean): THREE.BufferGeometry {
  let g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  g.applyMatrix4(matrix);
  for (const name of Object.keys(g.attributes)) {
    if (!KEEP.includes(name) && !(withColor && name === 'color')) g.deleteAttribute(name);
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  if (withColor && !g.attributes.color) {
    const c = new Float32Array(g.attributes.position.count * 3).fill(1);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  g = g.index ? g.toNonIndexed() : g;
  return g;
}

export interface OrnamentPrototype {
  group: THREE.Group;
  /** Bounding sphere for hit-testing, in model units. */
  center: THREE.Vector3;
  radius: number;
  height: number;
}

const prototypes = new Map<string, OrnamentPrototype>();

export function getOrnamentPrototype(kind: OrnamentKind, color: ColorKey, finish: FinishKey): OrnamentPrototype {
  const key = `${kind}:${color}:${finish}`;
  const hit = prototypes.get(key);
  if (hit) return hit;

  const vertexColoured = !!VERTEX_COLOURED[kind];
  const body = bodyMaterial(color, finish, { vertexColors: vertexColoured });
  const root = new THREE.Group();
  root.add(...BUILDERS[kind](body, color, finish));
  root.updateMatrixWorld(true);

  // Resolve stripe placeholders (-1) to the chosen colour.
  const stripe = new THREE.Color(COLORS[color].base);

  const byMaterial = new Map<Mat, THREE.BufferGeometry[]>();
  const order: Mat[] = [];
  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh) return;
    const mat = m.material as Mat;
    const withColor = !!(mat as THREE.MeshStandardMaterial).vertexColors;
    const g = prepare(m.geometry, m.matrixWorld, withColor);
    if (withColor) {
      const c = g.attributes.color as THREE.BufferAttribute;
      for (let i = 0; i < c.count; i++) if (c.getX(i) < 0) c.setXYZ(i, stripe.r, stripe.g, stripe.b);
    }
    if (!byMaterial.has(mat)) {
      byMaterial.set(mat, []);
      order.push(mat);
    }
    byMaterial.get(mat)!.push(g);
  });

  const group = new THREE.Group();
  for (const mat of order) {
    const merged = mergeGeometries(byMaterial.get(mat)!, false);
    if (!merged) continue;
    merged.computeBoundingSphere();
    const m = new THREE.Mesh(merged, mat);
    if (mat.transparent) m.renderOrder = 2;
    group.add(m);
  }

  const bbox = new THREE.Box3().setFromObject(group);
  const center = bbox.getCenter(new THREE.Vector3());
  const size = bbox.getSize(new THREE.Vector3());
  const proto: OrnamentPrototype = { group, center, radius: Math.max(size.x, size.y) * 0.55, height: size.y };
  prototypes.set(key, proto);
  return proto;
}
