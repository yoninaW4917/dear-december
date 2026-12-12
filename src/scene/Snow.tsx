import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { createRng } from '../lib/rng';
import { useExperience } from '../state/experienceStore';
import type { SnowStyle } from '../types';
import { sceneUniforms } from './sceneState';

/**
 * GPU snowfall: positions are computed in the vertex shader from time, so the
 * CPU does nothing per frame. Near flakes are large and soft (bokeh), far ones
 * small — real depth and parallax as the camera orbits.
 */
export function Snow({ count, style, reducedMotion }: { count: number; style: SnowStyle; reducedMotion: boolean }) {
  const { geometry, material } = useMemo(() => {
    const rng = createRng(1212);
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 0.5 + Math.sqrt(rng.next()) * 15;
      const a = rng.next() * Math.PI * 2;
      pos.set([Math.cos(a) * r, rng.next() * 14, Math.sin(a) * r], i * 3);
      seed.set([rng.next(), rng.next(), rng.next()], i * 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uFall: { value: 1 },
        uDensity: { value: 1 },
        uDay: sceneUniforms.uDay,
        uPixel: { value: Math.min(window.devicePixelRatio, 2) },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aSeed;
        uniform float uTime; uniform float uFall; uniform float uDensity; uniform float uPixel;
        varying float vAlpha; varying float vSoft;
        void main() {
          vec3 p = position;
          float speed = 0.35 + aSeed.x * 0.55;
          p.y = mod(p.y - uTime * speed * uFall, 14.0) - 0.5;
          p.x += sin(uTime * 0.4 * uFall + aSeed.y * 30.0) * (0.25 + aSeed.z * 0.4) + uTime * 0.05 * uFall;
          p.z += cos(uTime * 0.33 * uFall + aSeed.z * 30.0) * 0.3;
          p.x = mod(p.x + 15.5, 31.0) - 15.5;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float depth = -mv.z;
          float size = (0.035 + aSeed.y * 0.05) * 900.0 / depth;
          vSoft = (1.0 - smoothstep(0.6, 2.0, depth));
          gl_PointSize = clamp(size, 1.0, 64.0) * uPixel * 0.5;
          float visible = step(aSeed.z, uDensity);
          vAlpha = visible * smoothstep(0.0, 1.0, p.y) * (0.45 + aSeed.x * 0.5) * smoothstep(0.25, 1.4, depth);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uDay; varying float vAlpha; varying float vSoft;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = (1.0 - smoothstep(mix(0.15, 0.45, 1.0 - vSoft), 0.5, d)) * vAlpha * mix(1.0, 0.85, uDay);
          if (a < 0.01) discard;
          gl_FragColor = vec4(mix(vec3(0.94, 0.96, 1.0), vec3(1.0), uDay), a);
        }`,
    });
    return { geometry, material };
  }, [count]);

  const base = style === 'still' ? 0.12 : style === 'flurry' ? 1 : 0.55;
  useFrame((_, delta) => {
    const blizzard = performance.now() < useExperience.getState().blizzardUntil;
    const target = blizzard ? 1 : base;
    const u = material.uniforms;
    u.uDensity.value += (target - u.uDensity.value) * Math.min(1, delta * 1.5);
    u.uFall.value += ((blizzard ? 2.6 : reducedMotion ? 0.25 : 1) - u.uFall.value) * Math.min(1, delta * 1.5);
    u.uTime.value += delta;
  });

  return <points geometry={geometry} material={material} frustumCulled={false} renderOrder={4} />;
}
