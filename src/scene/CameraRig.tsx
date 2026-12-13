import { useEffect, useRef } from 'react';
import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useExperience } from '../state/experienceStore';
import { TREE } from '../tree/shape';
import { view } from '../flow/view';
import { director } from './sceneState';

/** Distance that frames the whole tree for the current aspect ratio. */
function fitDistance(camera: THREE.PerspectiveCamera, aspect: number): number {
  const v = THREE.MathUtils.degToRad(camera.fov);
  const byHeight = 3.25 / Math.tan(v / 2);
  const h = 2 * Math.atan(Math.tan(v / 2) * aspect);
  const byWidth = 2.35 / Math.tan(h / 2);
  return Math.max(byHeight, byWidth);
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function CameraRig({ reducedMotion }: { reducedMotion: boolean }) {
  const controls = useRef<OrbitControlsImpl>(null);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const phase = useExperience((s) => s.phase);
  const lastInteraction = useRef(0);
  const focus = useRef<{ from: number; to: number; start: number } | null>(null);
  const target = useRef(new THREE.Vector3(0, TREE.focusY, 0));

  const rest = fitDistance(camera, size.width / size.height);
  const introLength = reducedMotion ? 0 : 4.6;

  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    c.minDistance = rest * 0.42;
    c.maxDistance = rest * 1.35;
  }, [rest]);

  // Keyboard placement / accessible list asks the camera to face an angle.
  useEffect(
    () =>
      useExperience.subscribe((s, prev) => {
        if (s.focusAngle && s.focusAngle !== prev.focusAngle) {
          const az = Math.atan2(camera.position.x, camera.position.z);
          let to = s.focusAngle.angle;
          while (to - az > Math.PI) to -= Math.PI * 2;
          while (to - az < -Math.PI) to += Math.PI * 2;
          focus.current = { from: az, to, start: performance.now() };
          lastInteraction.current = performance.now();
        }
      }),
    [camera],
  );

  // Zoom buttons in the interface.
  useEffect(() => {
    const onZoom = (e: Event) => {
      const c = controls.current;
      if (!c) return;
      const factor = (e as CustomEvent<number>).detail;
      const offset = camera.position.clone().sub(c.target);
      offset.setLength(THREE.MathUtils.clamp(offset.length() * factor, c.minDistance, c.maxDistance));
      camera.position.copy(c.target).add(offset);
      lastInteraction.current = performance.now();
      c.update();
    };
    window.addEventListener('dd:zoom', onZoom);
    return () => window.removeEventListener('dd:zoom', onZoom);
  }, [camera]);

  useFrame((_, delta) => {
    view.azimuth = Math.atan2(camera.position.x, camera.position.z);
    const c = controls.current;
    if (!c) return;
    const t = (performance.now() - director.introStart) / 1000;

    if (t < introLength) {
      // Cinematic arrival: drift down from the sky towards the tree.
      const k = ease(Math.min(1, t / introLength));
      const dist = THREE.MathUtils.lerp(rest * 2.2, rest, k);
      const az = THREE.MathUtils.lerp(-0.5, 0, k);
      const y = THREE.MathUtils.lerp(5.8, 2.75, k);
      camera.position.set(Math.sin(az) * dist, y, Math.cos(az) * dist);
      target.current.set(0, THREE.MathUtils.lerp(4.6, TREE.focusY, k), 0);
      c.target.copy(target.current);
      c.enabled = false;
      c.update();
      return;
    }
    if (!c.enabled) {
      c.enabled = true;
      lastInteraction.current = performance.now();
    }

    if (focus.current) {
      const f = focus.current;
      const k = ease(Math.min(1, (performance.now() - f.start) / 900));
      const az = THREE.MathUtils.lerp(f.from, f.to, k);
      const offset = camera.position.clone().sub(c.target);
      const radius = Math.hypot(offset.x, offset.z);
      camera.position.set(c.target.x + Math.sin(az) * radius, camera.position.y, c.target.z + Math.cos(az) * radius);
      if (k >= 1) focus.current = null;
    }

    const idle = (performance.now() - lastInteraction.current) / 1000;
    c.autoRotate = !reducedMotion && phase === 'explore' && idle > 6 && !useExperience.getState().selectedId;
    c.autoRotateSpeed = 0.32;

    // During placement, ease in a little closer so spots are easier to tap.
    if (phase === 'place') {
      const offset = camera.position.clone().sub(c.target);
      const d = offset.length();
      const want = rest * 0.86;
      if (d > want + 0.05) {
        offset.setLength(THREE.MathUtils.lerp(d, want, Math.min(1, delta * 2)));
        camera.position.copy(c.target).add(offset);
      }
    }
    c.update();
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enablePan={false}
      enableDamping
      dampingFactor={0.08}
      rotateSpeed={0.55}
      zoomSpeed={0.7}
      minPolarAngle={1.02}
      maxPolarAngle={1.68}
      target={[0, TREE.focusY, 0]}
      onStart={() => (lastInteraction.current = performance.now())}
      onEnd={() => (lastInteraction.current = performance.now())}
    />
  );
}
