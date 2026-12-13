import { useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { audio } from '../audio/engine';
import { useExperience } from '../state/experienceStore';
import { useBursts } from './burstStore';

interface GiftSpec {
  position: [number, number];
  size: [number, number, number];
  rotation: number;
  paper: string;
  ribbon: string;
  surprise: { title: string; body: string; effect?: 'sparkle' | 'snow' };
}

const GIFTS: GiftSpec[] = [
  { position: [0.78, 0.62], size: [0.42, 0.34, 0.42], rotation: 0.4, paper: '#7a2533', ribbon: '#d9b56e', surprise: { title: 'Not until the 25th!', body: 'Someone’s been peeking…' } },
  { position: [-0.7, 0.78], size: [0.5, 0.26, 0.38], rotation: -0.3, paper: '#efe6d3', ribbon: '#7a2533', surprise: { title: 'Tissue paper', body: 'Just tissue paper. And a tiny note: “you’re loved”.' } },
  { position: [0.08, 1.08], size: [0.3, 0.3, 0.3], rotation: 0.9, paper: '#1f4a3a', ribbon: '#efe6d3', surprise: { title: 'A pocket of snow', body: 'It’s snowing a little harder now.', effect: 'snow' } },
  { position: [-1.08, 0.12], size: [0.36, 0.46, 0.36], rotation: 0.2, paper: '#1d2a4d', ribbon: '#d9b56e', surprise: { title: 'Fairy lights', body: 'The whole tree just winked at you.', effect: 'sparkle' } },
  { position: [1.12, -0.28], size: [0.34, 0.24, 0.5], rotation: -0.6, paper: '#d2b06c', ribbon: '#7a2533', surprise: { title: 'Ho ho… hm.', body: 'This one is labelled “for the person reading this”.' } },
];

function Gift({ spec }: { spec: GiftSpec }) {
  const lid = useRef<THREE.Group>(null);
  const hop = useRef(-10);
  const [w, h, d] = spec.size;
  const mats = useMemo(
    () => ({
      paper: new THREE.MeshPhysicalMaterial({ color: spec.paper, roughness: 0.45, clearcoat: 0.3, sheen: 0.3 }),
      ribbon: new THREE.MeshStandardMaterial({ color: spec.ribbon, roughness: 0.35, metalness: spec.ribbon === '#d9b56e' ? 0.9 : 0.1 }),
    }),
    [spec],
  );

  useFrame(() => {
    if (!lid.current) return;
    const t = (performance.now() - hop.current) / 1000;
    const y = t < 1.2 ? Math.max(0, Math.sin(Math.min(1, t / 0.55) * Math.PI) * 0.22 * Math.exp(-t * 1.2)) : 0;
    lid.current.position.y = h + y;
    lid.current.rotation.z = t < 1.2 ? Math.sin(t * 14) * 0.08 * Math.exp(-t * 3) : 0;
  });

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    hop.current = performance.now();
    audio.play('gift');
    const world = new THREE.Vector3();
    e.object.getWorldPosition(world);
    useBursts.getState().add([world.x, world.y + h, world.z], spec.ribbon, 40);
    const exp = useExperience.getState();
    if (spec.surprise.effect === 'sparkle') exp.sparkle();
    if (spec.surprise.effect === 'snow') exp.blizzard(9000);
    exp.showToast({ title: spec.surprise.title, body: spec.surprise.body, tone: 'magic' });
  };

  return (
    <group
      position={[spec.position[0], 0.04, spec.position[1]]}
      rotation-y={spec.rotation}
      onClick={onClick}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => (document.body.style.cursor = '')}
    >
      <mesh position={[0, h / 2, 0]} material={mats.paper}>
        <boxGeometry args={[w, h, d]} />
      </mesh>
      <mesh position={[0, h / 2, 0]} material={mats.ribbon}>
        <boxGeometry args={[w * 0.16, h + 0.002, d + 0.004]} />
      </mesh>
      <mesh position={[0, h / 2, 0]} material={mats.ribbon}>
        <boxGeometry args={[w + 0.004, h + 0.002, d * 0.16]} />
      </mesh>
      <group ref={lid} position={[0, h, 0]}>
        <mesh position={[0, 0.025, 0]} material={mats.paper}>
          <boxGeometry args={[w * 1.06, 0.05, d * 1.06]} />
        </mesh>
        <mesh position={[0, 0.025, 0]} material={mats.ribbon}>
          <boxGeometry args={[w * 0.17, 0.052, d * 1.07]} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * w * 0.12, 0.08, 0]} rotation={[0, 0, s * 0.5]} scale={[1, 0.62, 0.5]} material={mats.ribbon}>
            <torusGeometry args={[w * 0.12, w * 0.035, 8, 18]} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

export function Gifts() {
  return (
    <group>
      {GIFTS.map((g) => (
        <Gift key={g.paper} spec={g} />
      ))}
    </group>
  );
}
