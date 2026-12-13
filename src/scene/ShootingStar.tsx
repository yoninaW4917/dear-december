import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { sceneUniforms } from './sceneState';

/** Every so often, a shooting star crosses the night sky. */
export function ShootingStar() {
  const mesh = useRef<THREE.Mesh>(null);
  const state = useRef({ next: 0, start: 0, from: new THREE.Vector3(), dir: new THREE.Vector3() });
  const material = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 8;
    const g = c.getContext('2d')!;
    const grad = g.createLinearGradient(0, 0, 256, 0);
    grad.addColorStop(0, 'rgba(255,240,220,0)');
    grad.addColorStop(0.85, 'rgba(255,240,220,0.7)');
    grad.addColorStop(1, 'rgba(255,255,255,1)');
    g.fillStyle = grad;
    g.fillRect(0, 2, 256, 4);
    const tex = new THREE.CanvasTexture(c);
    return new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false, opacity: 0 });
  }, []);

  useFrame(({ camera }) => {
    const m = mesh.current;
    if (!m) return;
    const now = performance.now();
    const s = state.current;
    if (s.next === 0) s.next = now + 9000 + Math.random() * 12000;
    if (now > s.next && s.start === 0 && sceneUniforms.uDay.value < 0.3) {
      s.start = now;
      const az = Math.atan2(camera.position.x, camera.position.z) + Math.PI + (Math.random() - 0.5) * 1.6;
      s.from.set(Math.sin(az) * 60, 22 + Math.random() * 14, Math.cos(az) * 60);
      s.dir.set(Math.cos(az) * (Math.random() < 0.5 ? 1 : -1), -0.35, -Math.sin(az)).normalize();
    }
    if (s.start > 0) {
      const t = (now - s.start) / 1000;
      if (t > 1.2) {
        s.start = 0;
        s.next = now + 25000 + Math.random() * 45000;
        material.opacity = 0;
        return;
      }
      m.position.copy(s.from).addScaledVector(s.dir, t * 34);
      m.lookAt(camera.position);
      const angle = Math.atan2(s.dir.y, Math.hypot(s.dir.x, s.dir.z));
      m.rotateZ(angle * 0.5);
      material.opacity = Math.sin(Math.min(1, t / 1.2) * Math.PI);
    }
  });

  return (
    <mesh ref={mesh} material={material} renderOrder={-7} frustumCulled={false}>
      <planeGeometry args={[9, 0.12]} />
    </mesh>
  );
}
