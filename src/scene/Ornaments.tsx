import { memo, useEffect, useMemo, useRef } from 'react';
import { fromLabel, sealedLabel } from '../lib/labels';
import { Html } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { ORNAMENTS } from '../../supabase/functions/_shared/catalog';
import { audio } from '../audio/engine';
import { getOrnamentPrototype, U } from '../ornaments/three/builders';
import { useExperience } from '../state/experienceStore';
import { useTreeStore } from '../state/treeStore';
import { spotOf } from '../tree/shape';
import type { PublicOrnament } from '../types';
import { useBursts } from './burstStore';
import { DEFAULT_HANG, HANG } from '../ornaments/hang';
import { ORNAMENT_SCALE } from './sceneState';
import { glowTexture } from './textures';

interface Live {
  pivot: THREE.Group;
  phase: number;
  spawn: number;
  impulse: number;
  impulseAt: number;
  hovered: boolean;
}

const registry = new Map<string, Live>();
/** When an optimistic ornament becomes the confirmed one, keep its animation. */
const spawnBySlot = new Map<number, number>();
let initialRenderDone = false;

/** The ornament model hanging from its hook, shared by the tree and placement ghost. */
export function OrnamentModel({ ornament, opacity }: { ornament: Pick<PublicOrnament, 'kind' | 'color' | 'finish'>; opacity?: number }) {
  const proto = getOrnamentPrototype(ornament.kind, ornament.color, ornament.finish);
  const object = useMemo(() => {
    const clone = proto.group.clone();
    if (opacity !== undefined) {
      clone.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          const mat = (m.material as THREE.Material).clone();
          mat.transparent = true;
          mat.opacity = opacity;
          mat.depthWrite = false;
          m.material = mat;
        }
      });
    }
    return clone;
  }, [proto, opacity]);
  const hang = HANG[ornament.kind] ?? DEFAULT_HANG;
  return (
    <group>
      {hang.wire > 0 && (
        <mesh position={[0, -hang.wire / 2, 0]}>
          <cylinderGeometry args={[0.0022, 0.0022, hang.wire, 4]} />
          <meshStandardMaterial color="#d9b56e" metalness={1} roughness={0.3} />
        </mesh>
      )}
      <primitive object={object} position={[hang.offset[0] * U * ORNAMENT_SCALE, -hang.wire + hang.offset[1] * U * ORNAMENT_SCALE, 0]} scale={ORNAMENT_SCALE} />
    </group>
  );
}

const OrnamentOnTree = memo(function OrnamentOnTree({ ornament, pending }: { ornament: PublicOrnament; pending: boolean }) {
  // Keyed on the values, so refreshing the tree doesn't re-hang every ornament.
  const { slot: slotId, pos_x, pos_y, pos_z } = ornament;
  const slot = useMemo(() => spotOf({ slot: slotId, pos_x, pos_y, pos_z }), [slotId, pos_x, pos_y, pos_z]);
  const pivot = useRef<THREE.Group>(null);
  const halo = useRef<THREE.Sprite>(null);
  const isHovered = useExperience((s) => s.hoveredId === ornament.id);
  const isSelected = useExperience((s) => s.selectedId === ornament.id);
  const revealMode = useExperience((s) => s.revealMode);
  const season = useTreeStore((s) => s.season);
  const proto = getOrnamentPrototype(ornament.kind, ornament.color, ornament.finish);
  const hang = HANG[ornament.kind] ?? DEFAULT_HANG;
  const hitCenter = useMemo(
    () => new THREE.Vector3((proto.center.x + hang.offset[0] * U) * ORNAMENT_SCALE, -hang.wire + (proto.center.y + hang.offset[1] * U) * ORNAMENT_SCALE, 0),
    [proto, hang],
  );

  useEffect(() => {
    if (!pivot.current) return;
    const now = performance.now();
    const handedOver = spawnBySlot.get(slot.id);
    const continuing = handedOver !== undefined && now - handedOver < 6000;
    const animate = initialRenderDone || pending;
    const spawn = continuing ? handedOver : animate ? now : -1e9;
    if (pending) spawnBySlot.set(slot.id, spawn);
    registry.set(ornament.id, {
      pivot: pivot.current,
      phase: (slot.id * 2.399) % (Math.PI * 2),
      spawn,
      impulse: 0,
      impulseAt: 0,
      hovered: false,
    });
    if (animate && !pending && !continuing) {
      useBursts.getState().add([slot.x, slot.y - 0.1, slot.z], '#ffe2a8', 36);
    }
    if (!pending && continuing) spawnBySlot.delete(slot.id);
    return () => {
      registry.delete(ornament.id);
    };
  }, [ornament.id, slot, pending]);

  useFrame(() => {
    if (halo.current) {
      const m = halo.current.material as THREE.SpriteMaterial;
      const t = performance.now() / 1000;
      m.opacity = (revealMode ? 0.55 + 0.25 * Math.sin(t * 2 + slot.id) : 0) + (isHovered || isSelected ? 0.35 : 0) + (pending ? 0.4 + 0.3 * Math.sin(t * 6) : 0);
    }
  });

  const exp = useExperience.getState;
  const onOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (exp().phase === 'place') return;
    exp().setHovered(ornament.id);
    document.body.style.cursor = 'pointer';
    const live = registry.get(ornament.id);
    if (live) {
      live.impulse = 1;
      live.impulseAt = performance.now();
    }
    audio.play('hover');
  };
  const onOut = () => {
    if (exp().hoveredId === ornament.id) exp().setHovered(null);
    document.body.style.cursor = '';
  };
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (exp().phase === 'place') return;
    const live = registry.get(ornament.id);
    if (live) {
      live.impulse = 1.6;
      live.impulseAt = performance.now();
    }
    if (exp().revealMode) {
      audio.play('select');
      exp().openLetter(ornament.id);
      return;
    }
    audio.play('hover');
    exp().setSelected(exp().selectedId === ornament.id ? null : ornament.id);
  };

  const spec = ORNAMENTS[ornament.kind];
  const showLabel = (isHovered || isSelected) && !pending;

  return (
    <group position={[slot.x, slot.y, slot.z]} rotation-y={slot.angle}>
      <group ref={pivot}>
        <OrnamentModel ornament={ornament} />
        <sprite ref={halo} position={hitCenter} scale={[0.42, 0.42, 1]} renderOrder={3}>
          <spriteMaterial
            map={glowTexture('rgba(255,220,160,1)', 'rgba(255,200,120,0)', 64)}
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            toneMapped={false}
            opacity={0}
          />
        </sprite>
        <mesh position={hitCenter} onPointerOver={onOver} onPointerOut={onOut} onClick={onClick}>
          <sphereGeometry args={[Math.max(0.09, proto.radius * ORNAMENT_SCALE * 0.95), 10, 8]} />
          <meshBasicMaterial colorWrite={false} depthWrite={false} />
        </mesh>
        {showLabel && (
          <Html position={[hitCenter.x, hitCenter.y - proto.height * ORNAMENT_SCALE * 0.62, 0]} center zIndexRange={[20, 10]} pointerEvents="none">
            <div className="ornament-label" role="status">
              <span className="ornament-label__name">{spec.name}</span>
              <span className="ornament-label__from">{fromLabel(ornament.display_name)}</span>
              <span className="ornament-label__seal">{revealMode ? 'Tap to open the letter' : sealedLabel(season?.unlock_at, season?.timezone)}</span>
            </div>
          </Html>
        )}
      </group>
    </group>
  );
});

export function Ornaments({ reducedMotion }: { reducedMotion: boolean }) {
  const ornaments = useTreeStore((s) => s.ornaments);
  const hanging = useExperience((s) => s.hanging);

  useEffect(() => {
    const id = window.setTimeout(() => (initialRenderDone = true), 400);
    return () => window.clearTimeout(id);
  }, []);

  useFrame(() => {
    const now = performance.now();
    const t = now / 1000;
    const wind = reducedMotion ? 0.006 : 0.028;
    for (const live of registry.values()) {
      const age = (now - live.spawn) / 1000;
      let drop = 0;
      let scale = 1;
      if (age < 1.6) {
        // Lowered in on a string, then a little bounce.
        const k = Math.min(1, age / 1.1);
        const ease = 1 - Math.pow(1 - k, 3);
        drop = (1 - ease) * 0.75 + Math.sin(Math.min(1, age / 1.6) * Math.PI * 3) * 0.02 * (1 - Math.min(1, age / 1.6));
        scale = 0.6 + 0.4 * ease;
      }
      const sinceImpulse = (now - live.impulseAt) / 1000;
      const impulse = live.impulse * Math.exp(-sinceImpulse * 2.2) * Math.sin(sinceImpulse * 7);
      const swingIn = age < 1.6 ? (1 - age / 1.6) * 0.25 * Math.sin(age * 9) : 0;
      live.pivot.position.y = drop;
      live.pivot.scale.setScalar(scale);
      live.pivot.rotation.z = Math.sin(t * 0.9 + live.phase) * wind + impulse * 0.22 + swingIn;
      live.pivot.rotation.x = Math.sin(t * 0.7 + live.phase * 1.7) * wind * 0.6 + impulse * 0.08;
    }
  });

  const list = hanging && !ornaments.some((o) => o.slot === hanging.slot) ? [...ornaments, hanging] : ornaments;
  return (
    <group>
      {list.map((o) => (
        <OrnamentOnTree key={o.id} ornament={o} pending={o === hanging} />
      ))}
    </group>
  );
}
