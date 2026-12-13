import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { PROFILES, smoothProfile } from '../ornaments/shapes';
import { useExperience } from '../state/experienceStore';
import { TREE } from '../tree/shape';
import type { TopperStyle } from '../types';
import { sceneUniforms } from './sceneState';
import { flareTexture, glowTexture } from './textures';
import { audio } from '../audio/engine';

function facetedStar(points: number, outer: number[], inner: number, depth: number): THREE.BufferGeometry {
  const pts: [number, number][] = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer[(i / 2) % outer.length] : inner;
    const a = Math.PI / 2 + (i * Math.PI) / points;
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  const pos: number[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    pos.push(0, 0, depth, a[0], a[1], 0, b[0], b[1], 0);
    pos.push(0, 0, -depth, b[0], b[1], 0, a[0], a[1], 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

export function Topper({ style }: { style: TopperStyle }) {
  const group = useRef<THREE.Group>(null);
  const halo = useRef<THREE.Sprite>(null);
  const flare = useRef<THREE.Sprite>(null);
  const light = useRef<THREE.PointLight>(null);
  const spin = useRef(0);

  const geometry = useMemo(() => {
    if (style === 'finial') {
      const pts = smoothProfile(PROFILES.finial, 5).map(([r, y]) => new THREE.Vector2(Math.max(0.0005, r * 0.005), 0.42 - y * 0.0055));
      return new THREE.LatheGeometry(pts, 40);
    }
    if (style === 'north-star') return facetedStar(8, [0.36, 0.2], 0.075, 0.08);
    return facetedStar(5, [0.3], 0.125, 0.085);
  }, [style]);

  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#e6c47e',
        metalness: 1,
        roughness: style === 'finial' ? 0.12 : 0.2,
        emissive: new THREE.Color('#ffb85c'),
        emissiveIntensity: 0,
        envMapIntensity: 2,
      }),
    [style],
  );

  useFrame((_, delta) => {
    const t = sceneUniforms.uTime.value;
    const ignite = THREE.MathUtils.smoothstep(sceneUniforms.uIllum.value, 0.88, 1);
    const day = sceneUniforms.uDay.value;
    const sparkle = sceneUniforms.uSparkle.value > 0 ? 0.6 : 0;
    material.emissiveIntensity = ignite * (0.55 + 0.12 * Math.sin(t * 1.7) + sparkle) * (1 - day * 0.6);
    spin.current += delta * 0.15;
    if (group.current && style !== 'finial') group.current.rotation.y = Math.sin(t * 0.35) * 0.35;
    if (halo.current) {
      const m = halo.current.material as THREE.SpriteMaterial;
      m.opacity = ignite * (0.42 + 0.08 * Math.sin(t * 1.3)) * (1 - day * 0.7);
      const s = 0.95 + 0.05 * Math.sin(t * 0.9) + sceneUniforms.uGlow.value * 0.18;
      halo.current.scale.set(s, s, 1);
    }
    if (flare.current) {
      const m = flare.current.material as THREE.SpriteMaterial;
      m.opacity = ignite * (0.55 + 0.25 * Math.sin(t * 2.1)) * (1 - day * 0.75);
      m.rotation = spin.current;
      const s = 0.9 + sceneUniforms.uGlow.value * 0.3;
      flare.current.scale.set(s, s, 1);
    }
    if (light.current) light.current.intensity = ignite * 2.2 * (1 - day * 0.5);
  });

  const y = TREE.topperY + (style === 'finial' ? -0.12 : 0.1);

  return (
    <group position={[0, y, 0]}>
      <group
        ref={group}
        onClick={(e) => {
          e.stopPropagation();
          useExperience.getState().sparkle();
          audio.play('wish');
          useExperience.getState().showToast({ title: 'Make a wish', body: 'The star heard you.', tone: 'magic' });
        }}
        onPointerOver={() => (document.body.style.cursor = 'pointer')}
        onPointerOut={() => (document.body.style.cursor = '')}
      >
        <mesh geometry={geometry} material={material} />
      </group>
      <sprite ref={halo} renderOrder={5}>
        <spriteMaterial
          map={glowTexture('rgba(255,214,150,1)', 'rgba(255,190,110,0)')}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
          opacity={0}
        />
      </sprite>
      <sprite ref={flare} renderOrder={6}>
        <spriteMaterial map={flareTexture()} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} opacity={0} />
      </sprite>
      <pointLight ref={light} color="#ffc27a" intensity={0} distance={2.6} decay={2} />
    </group>
  );
}
