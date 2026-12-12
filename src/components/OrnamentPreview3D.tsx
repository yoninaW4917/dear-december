import { Suspense } from 'react';
import { Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { getOrnamentPrototype } from '../ornaments/three/builders';
import { OrnamentModel } from '../scene/Ornaments';
import { ORNAMENT_SCALE } from '../scene/sceneState';
import type { ColorKey, FinishKey, OrnamentKind } from '../types';

/** Drag-to-turn preview of the ornament being chosen. */
export default function OrnamentPreview3D({ kind, color, finish }: { kind: OrnamentKind; color: ColorKey; finish: FinishKey }) {
  const proto = getOrnamentPrototype(kind, color, finish);
  const s = 1 / (ORNAMENT_SCALE * Math.max(proto.height, 0.9));
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ fov: 30, position: [0, 0, 3.4] }}
      gl={{ antialias: true, alpha: true, toneMapping: THREE.AgXToneMapping, toneMappingExposure: 1.1 }}
      style={{ position: 'absolute', inset: 0 }}
      aria-hidden
    >
      <Suspense fallback={null}>
        <Environment resolution={64} frames={1}>
          <color attach="background" args={['#120d14']} />
          <Lightformer form="rect" intensity={2.6} color="#ffbe7a" position={[2.5, 1.5, 3]} scale={[2.5, 1.2, 1]} />
          <Lightformer form="ring" intensity={1.8} color="#ffe0ac" position={[-2.5, 2, 2]} scale={1.4} />
          <Lightformer form="rect" intensity={1.2} color="#a8bce6" position={[0, 4, -3]} scale={[5, 2, 1]} />
          <Lightformer form="rect" intensity={0.9} color="#7a2533" position={[3, -1, -2]} scale={[3, 3, 1]} />
        </Environment>
        <ambientLight intensity={0.4} />
        <directionalLight position={[2, 3, 4]} intensity={1.6} color="#fff1dc" />
        <pointLight position={[-2, -1, 2]} intensity={6} color="#ffb070" distance={6} />
        <group scale={s} position={[-proto.center.x * ORNAMENT_SCALE * s, -proto.center.y * ORNAMENT_SCALE * s + 0.05, 0]}>
          <OrnamentModel ornament={{ kind, color, finish }} />
        </group>
        <OrbitControls enableZoom={false} enablePan={false} autoRotate autoRotateSpeed={2.2} minPolarAngle={1.1} maxPolarAngle={2} />
      </Suspense>
    </Canvas>
  );
}
