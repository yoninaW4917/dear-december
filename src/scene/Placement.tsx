import { useMemo, useRef } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { audio } from '../audio/engine';
import { useExperience } from '../state/experienceStore';
import { useTreeStore } from '../state/treeStore';
import { getSlots, silhouetteRadius, TREE } from '../tree/shape';
import { nearestFreeSlot } from '../flow/slots';
import { OrnamentModel } from './Ornaments';
import { glowTexture } from './textures';

function FreeSlotMotes({ taken }: { taken: Set<number> }) {
  const free = useMemo(() => getSlots().filter((s) => !taken.has(s.id)), [taken]);
  const { geometry, material } = useMemo(() => {
    const pos = new Float32Array(free.length * 3);
    const seed = new Float32Array(free.length);
    free.forEach((s, i) => {
      // On the outer surface of the needles, so the marker is never buried.
      const out = (silhouetteRadius(s.y) * 1.02) / (s.radius || 1);
      pos.set([s.x * out, s.y - 0.05, s.z * out], i * 3);
      seed[i] = (s.id * 0.618) % 1;
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uPixel: { value: Math.min(window.devicePixelRatio, 2) } },
      vertexShader: /* glsl */ `
        attribute float aSeed; uniform float uTime; uniform float uPixel; varying float vA;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          vA = 0.55 + 0.45 * sin(uTime * 2.4 + aSeed * 12.0);
          gl_PointSize = 64.0 * uPixel / -mv.z * 4.0;
        }`,
      fragmentShader: /* glsl */ `
        varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float core = (1.0 - smoothstep(0.0, 0.09, d));
          float ring = (1.0 - smoothstep(0.0, 0.035, abs(d - 0.24))) * 0.55;
          float glow = (1.0 - smoothstep(0.0, 0.5, d)) * 0.3;
          float a = (core + ring + glow) * vA;
          gl_FragColor = vec4(vec3(1.0, 0.86, 0.58) * a * 2.2, a);
        }`,
    });
    return { geometry, material };
  }, [free]);
  useFrame((_, dt) => (material.uniforms.uTime.value += dt));
  return <points geometry={geometry} material={material} frustumCulled={false} renderOrder={7} />;
}

function Ghost() {
  const draft = useExperience((s) => s.draft);
  const chosen = useExperience((s) => s.chosenSlot);
  const preview = useExperience((s) => s.previewSlot);
  const slotId = chosen ?? preview;
  const group = useRef<THREE.Group>(null);
  const ring = useRef<THREE.Sprite>(null);
  useFrame(() => {
    const t = performance.now() / 1000;
    if (group.current) group.current.rotation.z = Math.sin(t * 2.2) * 0.06;
    if (ring.current) {
      const s = 0.3 + Math.sin(t * 3) * 0.03;
      ring.current.scale.set(s, s, 1);
      (ring.current.material as THREE.SpriteMaterial).opacity = chosen !== null ? 0.55 : 0.3;
    }
  });
  if (slotId === null) return null;
  const slot = getSlots()[slotId];
  return (
    <group position={[slot.x, slot.y, slot.z]} rotation-y={slot.angle}>
      <group ref={group}>
        <OrnamentModel ornament={draft} opacity={chosen !== null ? 0.95 : 0.6} />
      </group>
      <sprite ref={ring} position={[0, -0.12, 0.02]} renderOrder={8}>
        <spriteMaterial map={glowTexture('rgba(255,225,170,1)', 'rgba(255,200,120,0)', 64)} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>
    </group>
  );
}

export function Placement() {
  const phase = useExperience((s) => s.phase);
  const ornaments = useTreeStore((s) => s.ornaments);
  const camera = useThree((s) => s.camera);
  const taken = useMemo(() => new Set(ornaments.map((o) => o.slot)), [ornaments]);
  const hull = useMemo(() => {
    const pts: THREE.Vector2[] = [new THREE.Vector2(0.01, TREE.foliageBase)];
    for (let y = TREE.foliageBase; y <= 4.7; y += 0.1) pts.push(new THREE.Vector2(silhouetteRadius(y) * 0.95, y));
    pts.push(new THREE.Vector2(0.01, 4.75));
    return new THREE.LatheGeometry(pts, 32);
  }, []);

  if (phase !== 'place' && phase !== 'hanging') return null;
  const active = phase === 'place';

  const pick = (e: ThreeEvent<PointerEvent | MouseEvent>) => nearestFreeSlot(e.point, taken, camera.position);

  return (
    <group>
      {active && <FreeSlotMotes taken={taken} />}
      {active && <Ghost />}
      {active && (
        <mesh
          geometry={hull}
          onPointerMove={(e) => {
            e.stopPropagation();
            const id = pick(e);
            if (id !== useExperience.getState().previewSlot) useExperience.getState().setPreviewSlot(id);
          }}
          onPointerOut={() => useExperience.getState().setPreviewSlot(null)}
          onClick={(e) => {
            e.stopPropagation();
            const id = pick(e);
            if (id === null) return;
            audio.play('select');
            useExperience.getState().chooseSlot(id);
          }}
        >
          <meshBasicMaterial colorWrite={false} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
}
