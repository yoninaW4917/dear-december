import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { generateTree, type TreeDetail } from '../tree/generator';
import { silhouetteRadius, TREE } from '../tree/shape';
import { useExperience } from '../state/experienceStore';
import { useTreeStore } from '../state/treeStore';
import type { Appearance } from '../types';
import { LIGHT_PALETTES, litFraction, sceneUniforms } from './sceneState';
import { glowTexture, needleTexture } from './textures';
import { Topper } from './Topper';

const UP = new THREE.Vector3(0, 1, 0);

function buildFoliage(detail: TreeDetail): THREE.BufferGeometry {
  const { tufts } = generateTree(detail);
  const quads = tufts.count * 2;
  const position = new Float32Array(quads * 12);
  const normal = new Float32Array(quads * 12);
  const uv = new Float32Array(quads * 8);
  const color = new Float32Array(quads * 12);
  const snow = new Float32Array(quads * 4);
  const glow = new Float32Array(quads * 4);
  const height = new Float32Array(quads * 4);
  const index = new Uint32Array(quads * 6);

  const inner = new THREE.Color('#0b1d15');
  const outer = new THREE.Color('#3a6a48');
  const tipTint = new THREE.Color('#5c8a56');
  const c = new THREE.Vector3();
  const t = new THREE.Vector3();
  const s = new THREE.Vector3();
  const n0 = new THREE.Vector3();
  const b = new THREE.Vector3();
  const radial = new THREE.Vector3();
  const n = new THREE.Vector3();
  const col = new THREE.Color();
  const tipCol = new THREE.Color();
  const q = new THREE.Quaternion();
  let v = 0;
  let quad = 0;

  const writeQuad = (axisB: THREE.Vector3, len: number, width: number, snowAmt: number, i: number, shade: number) => {
    const half = len / 2;
    const hw = width / 2;
    const corners = [
      [-half, -hw, 0, 0],
      [half, -hw, 1, 0],
      [half, hw, 1, 1],
      [-half, hw, 0, 1],
    ];
    const base = v;
    for (const [a, w, u, vv] of corners) {
      position[v * 3] = c.x + t.x * a + axisB.x * w;
      position[v * 3 + 1] = c.y + t.y * a + axisB.y * w;
      position[v * 3 + 2] = c.z + t.z * a + axisB.z * w;
      normal[v * 3] = n.x;
      normal[v * 3 + 1] = n.y;
      normal[v * 3 + 2] = n.z;
      uv[v * 2] = u;
      uv[v * 2 + 1] = vv;
      const cc = u > 0.5 ? tipCol : col;
      color[v * 3] = cc.r * (1 + shade * 0.07);
      color[v * 3 + 1] = cc.g * (1 + shade * 0.05);
      color[v * 3 + 2] = cc.b;
      snow[v] = snowAmt * (u > 0.5 ? 1 : 0.55);
      glow[v] = tufts.glow[i];
      height[v] = (c.y - TREE.foliageBase) / (TREE.foliageTop - TREE.foliageBase);
      v++;
    }
    index.set([base, base + 1, base + 2, base, base + 2, base + 3], quad * 6);
    quad++;
  };

  for (let i = 0; i < tufts.count; i++) {
    c.fromArray(tufts.center, i * 3);
    t.fromArray(tufts.tangent, i * 3).normalize();
    s.crossVectors(t, UP);
    if (s.lengthSq() < 1e-4) s.set(1, 0, 0);
    s.normalize();
    n0.crossVectors(s, t).normalize();
    q.setFromAxisAngle(t, tufts.roll[i]);
    s.applyQuaternion(q);
    n0.applyQuaternion(q);

    radial.set(c.x, 0, c.z);
    if (radial.lengthSq() < 1e-4) radial.set(0, 0, 1);
    radial.normalize();
    n.copy(radial).multiplyScalar(0.72).addScaledVector(n0, 0.45).add(new THREE.Vector3(0, 0.12, 0)).normalize();

    const ao = tufts.ao[i];
    col.copy(inner).lerp(outer, Math.pow(ao, 0.85));
    tipCol.copy(col).lerp(tipTint, 0.28 * ao);
    const len = tufts.size[i] * 1.18;
    writeQuad(s, len, len * 0.55, tufts.snow[i], i, tufts.shade[i]);
    b.copy(n0).multiplyScalar(0.8).addScaledVector(s, 0.4).normalize();
    writeQuad(b, len * 0.92, len * 0.42, tufts.snow[i] * 0.4, i, tufts.shade[i]);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.setAttribute('aSnow', new THREE.BufferAttribute(snow, 1));
  g.setAttribute('aGlow', new THREE.BufferAttribute(glow, 1));
  g.setAttribute('aH', new THREE.BufferAttribute(height, 1));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeBoundingSphere();
  return g;
}

function foliageMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    map: needleTexture(),
    vertexColors: true,
    alphaTest: 0.45,
    side: THREE.DoubleSide,
    roughness: 0.78,
    metalness: 0,
    envMapIntensity: 0.16,
  });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uSnow = sceneUniforms.uSnow;
    shader.uniforms.uGlow = sceneUniforms.uGlow;
    shader.uniforms.uIllum = sceneUniforms.uIllum;
    shader.uniforms.uLightColor = sceneUniforms.uLightColor;
    shader.uniforms.uDay = sceneUniforms.uDay;
    shader.uniforms.uSparkle = sceneUniforms.uSparkle;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aSnow; attribute float aGlow; attribute float aH;
        varying float vSnow; varying float vGlow; varying float vH;`,
      )
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vSnow = aSnow; vGlow = aGlow; vH = aH;`);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uSnow; uniform float uGlow; uniform float uIllum; uniform float uDay; uniform float uSparkle;
        uniform vec3 uLightColor;
        varying float vSnow; varying float vGlow; varying float vH;`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        {
          // Keep needles full at a distance: boost alpha on smaller mip levels.
          vec2 texel = vMapUv * vec2(256.0, 128.0);
          vec2 dx = dFdx(texel); vec2 dy = dFdy(texel);
          float mip = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
          diffuseColor.a *= 1.0 + mip * 0.3;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.93, 0.98), clamp(vSnow * uSnow, 0.0, 1.0) * 0.6);
        }`,
      )
      .replace('normal *= faceDirection;', '')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          float lit = smoothstep(vH - 0.08, vH + 0.02, uIllum * 1.12 - 0.05);
          float wave = exp(-pow((vH - uSparkle * 1.3 + 0.15) * 7.0, 2.0)) * step(0.001, uSparkle);
          // Fairy light falling on nearby needles: tinted by the needles themselves,
          // so the tree glows warm green-gold rather than turning orange.
          float g = min(vGlow, 1.2);
          vec3 bleed = diffuseColor.rgb * uLightColor * g * (uGlow * mix(1.7, 0.4, uDay) + wave * 3.0);
          totalEmissiveRadiance += lit * (bleed + uLightColor * g * g * 0.012 * (1.0 - uDay));
        }`,
      );
  };
  m.customProgramCacheKey = () => 'dear-december-foliage';
  return m;
}

function FairyLights({ detail, appearance }: { detail: TreeDetail; appearance: Appearance }) {
  const { lights } = generateTree(detail);
  const bulbs = useRef<THREE.InstancedMesh>(null);
  const halos = useRef<THREE.Points>(null);
  const palette = useMemo(() => LIGHT_PALETTES[appearance.lights].map((c) => new THREE.Color(c)), [appearance.lights]);

  const { haloGeo, haloMat, bulbGeo, bulbMat } = useMemo(() => {
    const haloGeo = new THREE.BufferGeometry();
    haloGeo.setAttribute('position', new THREE.BufferAttribute(lights.position, 3));
    haloGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(lights.count * 3), 3));
    const haloMat = new THREE.PointsMaterial({
      map: glowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)', 64),
      size: 0.2,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const bulbGeo = new THREE.SphereGeometry(0.019, 8, 6);
    const bulbMat = new THREE.MeshBasicMaterial({ toneMapped: false });
    return { haloGeo, haloMat, bulbGeo, bulbMat };
  }, [lights]);

  // Place bulbs once.
  useLayoutEffect(() => {
      const mesh = bulbs.current;
      if (!mesh) return;
      const m = new THREE.Matrix4();
      for (let i = 0; i < lights.count; i++) {
        m.makeTranslation(lights.position[i * 3], lights.position[i * 3 + 1], lights.position[i * 3 + 2]);
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, new THREE.Color(0, 0, 0));
      }
      mesh.instanceMatrix.needsUpdate = true;
  }, [lights]);

  const color = new THREE.Color();
  useFrame(() => {
    const mesh = bulbs.current;
    const pts = halos.current;
    if (!mesh || !pts || !mesh.instanceColor) return;
    const t = sceneUniforms.uTime.value;
    const illum = sceneUniforms.uIllum.value;
    const day = sceneUniforms.uDay.value;
    const sparkle = sceneUniforms.uSparkle.value;
    const lit = litFraction(useTreeStore.getState().ornaments.length) * lights.count;
    const reveal = useExperience.getState().revealMode ? 1.2 : 1;
    const haloColors = pts.geometry.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < lights.count; i++) {
      const h = lights.height[i];
      const on = Math.min(1, Math.max(0, (illum * 1.12 - 0.05 - h) / 0.06));
      const enabled = lights.rank[i] < lit ? 1 : 0;
      const phase = lights.phase[i];
      let k = 0.72 + 0.22 * Math.sin(t * (0.8 + (phase % 1.3)) + phase);
      k += Math.pow(Math.max(0, Math.sin(t * 0.45 + phase * 3.1)), 40) * 0.9; // occasional twinkle
      if (sparkle > 0) k += Math.exp(-Math.pow((h - sparkle * 1.3 + 0.15) * 7, 2)) * 1.6;
      const intensity = on * enabled * k * reveal;
      const base = palette[lights.palette[i] % palette.length];
      // Unlit bulbs read as small tinted glass beads, not black holes.
      color.copy(base).multiplyScalar(Math.max(0.09, intensity * (3.2 - day * 1.4)));
      mesh.setColorAt(i, color);
      color.copy(base).multiplyScalar(intensity * (0.2 - day * 0.14));
      haloColors.setXYZ(i, color.r, color.g, color.b);
    }
    mesh.instanceColor.needsUpdate = true;
    haloColors.needsUpdate = true;
  });

  return (
    <group>
      <instancedMesh ref={bulbs} args={[bulbGeo, bulbMat, lights.count]} frustumCulled={false} />
      <points ref={halos} geometry={haloGeo} material={haloMat} frustumCulled={false} />
    </group>
  );
}

function Garland({ detail }: { detail: TreeDetail }) {
  const { garland } = generateTree(detail);
  const ref = useRef<THREE.InstancedMesh>(null);
  const count = garland.length / 3;
  const [geo, mat] = useMemo(
    () => [new THREE.SphereGeometry(0.0115, 8, 6), new THREE.MeshStandardMaterial({ color: '#e2c27f', metalness: 1, roughness: 0.18, envMapIntensity: 1.8 })],
    [],
  );
  useLayoutEffect(() => {
      if (!ref.current) return;
      const m = new THREE.Matrix4();
      for (let i = 0; i < count; i++) {
        m.makeTranslation(garland[i * 3], garland[i * 3 + 1], garland[i * 3 + 2]);
        ref.current.setMatrixAt(i, m);
      }
      ref.current.instanceMatrix.needsUpdate = true;
  }, [garland, count]);
  return <instancedMesh ref={ref} args={[geo, mat, count]} frustumCulled={false} />;
}

function Stems({ detail }: { detail: TreeDetail }) {
  const { branches } = generateTree(detail);
  const ref = useRef<THREE.InstancedMesh>(null);
  const [geo, mat] = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.011, 0.022, 1, 5, 1, true);
    g.translate(0, 0.5, 0);
    g.rotateX(Math.PI / 2);
    return [g, new THREE.MeshStandardMaterial({ color: '#3d2c1f', roughness: 0.95 })];
  }, []);
  useLayoutEffect(() => {
      if (!ref.current) return;
      const m = new THREE.Matrix4();
      const a = new THREE.Vector3();
      const b = new THREE.Vector3();
      const o = new THREE.Object3D();
      branches.forEach((br, i) => {
        a.set(br.pts[0], br.pts[1], br.pts[2]);
        const j = Math.floor((br.pts.length / 3) * 0.6) * 3;
        b.set(br.pts[j], br.pts[j + 1], br.pts[j + 2]);
        o.position.copy(a);
        o.lookAt(b);
        o.scale.set(1, 1, a.distanceTo(b));
        o.updateMatrix();
        m.copy(o.matrix);
        ref.current!.setMatrixAt(i, m);
      });
      ref.current.instanceMatrix.needsUpdate = true;
  }, [branches]);
  return <instancedMesh ref={ref} args={[geo, mat, branches.length]} />;
}

export function Tree({ detail, appearance }: { detail: TreeDetail; appearance: Appearance }) {
  const foliage = useMemo(() => buildFoliage(detail), [detail]);
  const material = useMemo(() => foliageMaterial(), []);
  const core = useMemo(() => {
    const pts: THREE.Vector2[] = [];
    for (let y = TREE.foliageBase + 0.05; y <= TREE.foliageTop - 0.2; y += 0.1) pts.push(new THREE.Vector2(silhouetteRadius(y) * 0.7, y));
    pts.push(new THREE.Vector2(0.001, TREE.foliageTop - 0.15));
    return new THREE.LatheGeometry(pts, 24);
  }, []);
  const coreMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#04100a', roughness: 1, emissive: new THREE.Color('#121a0a') }), []);
  useFrame(() => {
    coreMat.emissiveIntensity = sceneUniforms.uIllum.value * sceneUniforms.uGlow.value * (1 - sceneUniforms.uDay.value * 0.8) * 0.45;
  });

  return (
    <group>
      <mesh geometry={foliage} material={material} />
      <mesh geometry={core} material={coreMat} />
      <mesh position={[0, TREE.trunkTop / 2, 0]}>
        <cylinderGeometry args={[0.025, 0.15, TREE.trunkTop, 10]} />
        <meshStandardMaterial color="#35251a" roughness={0.95} />
      </mesh>
      <Stems detail={detail} />
      <FairyLights detail={detail} appearance={appearance} />
      {appearance.garland && <Garland detail={detail} />}
      <Topper style={appearance.topper} />
    </group>
  );
}
