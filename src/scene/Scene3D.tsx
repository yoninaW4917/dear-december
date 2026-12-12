import { Suspense, useEffect, useMemo, useState } from 'react';
import { Environment, Lightformer, PerformanceMonitor } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useExperience } from '../state/experienceStore';
import { DETAIL } from '../tree/generator';
import type { Appearance, SceneMode } from '../types';
import { Bursts } from './Bursts';
import { CameraRig } from './CameraRig';
import { Director } from './Director';
import { Effects } from './Effects';
import { Gifts } from './Gifts';
import { Ornaments } from './Ornaments';
import { Placement } from './Placement';
import { ShootingStar } from './ShootingStar';
import { Snow } from './Snow';
import { Tree } from './Tree';
import { World } from './World';

export interface Scene3DProps {
  tier: 'high' | 'medium' | 'low';
  reducedMotion: boolean;
  appearance: Appearance;
  sceneMode: SceneMode;
  /** Stop rendering while a full-screen sheet covers the scene (saves battery). */
  paused: boolean;
  onContextLost(): void;
}

/** Reflections for the ornaments, rendered once from a few soft light panels. */
function Reflections() {
  return (
    <Environment resolution={64} frames={1} background={false}>
      <color attach="background" args={['#0a0f1e']} />
      <Lightformer form="rect" intensity={2.4} color="#ffb870" position={[3, 2, 3]} scale={[3, 1.4, 1]} />
      <Lightformer form="ring" intensity={1.6} color="#ffd9a0" position={[-3, 3, 3]} scale={1.6} />
      <Lightformer form="rect" intensity={1.4} color="#a8bce6" position={[-2, 7, -4]} scale={[7, 2, 1]} />
      <Lightformer form="circle" intensity={3.2} color="#ffcf8a" position={[0, 1, 5]} scale={0.8} />
      <Lightformer form="rect" intensity={0.8} color="#7a2533" position={[4, 0, -3]} scale={[3, 3, 1]} />
    </Environment>
  );
}

/** Low-tier devices render at 30 fps to stay cool. */
function FrameLimiter({ fps }: { fps: number }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    let raf = 0;
    let last = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (t - last >= 1000 / fps - 2) {
        last = t;
        invalidate();
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [fps, invalidate]);
  return null;
}

export default function Scene3D({ tier, reducedMotion, appearance, sceneMode, paused, onContextLost }: Scene3DProps) {
  const [degraded, setDegraded] = useState(false);
  const detail = DETAIL[tier];
  const effectsTier = tier === 'low' || degraded ? null : tier;
  const dpr = useMemo<[number, number] | number>(() => (tier === 'high' ? [1, 1.75] : tier === 'medium' ? [1, 1.5] : [1, 1.25]), [tier]);
  const frameloop = paused ? 'never' : tier === 'low' ? 'demand' : 'always';

  return (
    <Canvas
      className="scene-canvas"
      dpr={degraded ? 1 : dpr}
      frameloop={frameloop}
      gl={{ antialias: effectsTier === null, powerPreference: 'high-performance', alpha: false, stencil: false }}
      camera={{ fov: 36, near: 0.1, far: 220, position: [0, 6, 22] }}
      onCreated={({ gl, scene, invalidate }) => {
        // Handy while tuning the look: window.__dearDecember in the dev console.
        if (import.meta.env.DEV) Object.assign(window, { __dearDecember: { scene, gl, invalidate, THREE } });
        gl.toneMapping = THREE.AgXToneMapping;
        gl.toneMappingExposure = 1.05;
        gl.domElement.addEventListener('webglcontextlost', (e) => {
          e.preventDefault();
          onContextLost();
        });
      }}
      onPointerMissed={() => {
        useExperience.getState().setSelected(null);
      }}
      aria-hidden
    >
      <PerformanceMonitor flipflops={2} onDecline={() => setDegraded(true)} />
      {tier === 'low' && !paused && <FrameLimiter fps={30} />}
      <Suspense fallback={null}>
        <Reflections />
        <World tier={tier} />
        <Tree detail={detail} appearance={appearance} />
        <Ornaments reducedMotion={reducedMotion} />
        <Placement />
        <Gifts />
        <Snow count={tier === 'high' ? 1800 : tier === 'medium' ? 1100 : 650} style={appearance.snow} reducedMotion={reducedMotion} />
        <Bursts />
        {!reducedMotion && <ShootingStar />}
        <Director appearance={appearance} sceneMode={sceneMode} reducedMotion={reducedMotion} />
        <CameraRig reducedMotion={reducedMotion} />
        {effectsTier && <Effects tier={effectsTier} />}
      </Suspense>
    </Canvas>
  );
}
