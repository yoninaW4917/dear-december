import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { createRng } from '../lib/rng';
import { useBursts, type Burst } from './burstStore';
import { glowTexture } from './textures';

function BurstPoints({ burst }: { burst: Burst }) {
  const ref = useRef<THREE.Points>(null);
  const { geometry, velocities } = useMemo(() => {
    const geometry = new THREE.BufferGeometry();
    const pos = new Float32Array(burst.count * 3);
    const velocities = new Float32Array(burst.count * 3);
    const rng = createRng(burst.id * 7919);
    for (let i = 0; i < burst.count; i++) {
      const u = rng.next() * 2 - 1;
      const th = rng.next() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      const speed = 0.6 + rng.next() * 1.3;
      velocities.set([Math.cos(th) * r * speed, Math.abs(u) * speed * 0.9 + 0.5, Math.sin(th) * r * speed], i * 3);
    }
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return { geometry, velocities };
  }, [burst]);

  useFrame(() => {
    const pts = ref.current;
    if (!pts) return;
    const t = (performance.now() - burst.start) / 1000;
    const pos = pts.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < burst.count; i++) {
      const drag = (1 - Math.exp(-t * 2.2)) / 2.2;
      pos.setXYZ(i, velocities[i * 3] * drag, velocities[i * 3 + 1] * drag - 0.35 * t * t, velocities[i * 3 + 2] * drag);
    }
    pos.needsUpdate = true;
    const m = pts.material as THREE.PointsMaterial;
    m.opacity = Math.max(0, 1 - t / 2.2);
    m.size = 0.09 * (1 + Math.sin(t * 20) * 0.15);
  });

  return (
    <points ref={ref} geometry={geometry} position={burst.position} frustumCulled={false}>
      <pointsMaterial
        map={glowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)', 64)}
        color={new THREE.Color(burst.color).multiplyScalar(2.4)}
        size={0.09}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
      />
    </points>
  );
}

export function Bursts() {
  const bursts = useBursts((s) => s.bursts);
  useFrame(() => useBursts.getState().prune());
  return (
    <>
      {bursts.map((b) => (
        <BurstPoints key={b.id} burst={b} />
      ))}
    </>
  );
}
