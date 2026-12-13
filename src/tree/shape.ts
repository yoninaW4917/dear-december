import { SLOT_ROWS } from '../../supabase/functions/_shared/catalog';
import { createRng } from '../lib/rng';

/** Tree proportions in world units (≈ metres). */
export const TREE = {
  foliageBase: 0.45,
  foliageTop: 4.95,
  baseRadius: 2.05,
  exponent: 0.92,
  trunkTop: 4.85,
  topperY: 5.08,
  /** Where the camera looks. */
  focusY: 2.45,
} as const;

/** Outer radius of the tree's silhouette at height y. */
export function silhouetteRadius(y: number): number {
  const t = (y - TREE.foliageBase) / (TREE.foliageTop - TREE.foliageBase);
  if (t <= 0) return TREE.baseRadius;
  if (t >= 1) return 0;
  return TREE.baseRadius * Math.pow(1 - t, TREE.exponent);
}

export interface Slot {
  id: number;
  row: number;
  /** Hook point where the ornament hangs. */
  x: number;
  y: number;
  z: number;
  /** Angle around the trunk; 0 faces the default camera (+z). */
  angle: number;
  radius: number;
}

/**
 * Where an ornament hangs: its saved coordinates, or its slot's when it hasn't
 * been saved yet (the ornament you are hanging right now).
 */
export function spotOf(ornament: { slot: number; pos_x?: number; pos_y?: number; pos_z?: number }): Slot {
  const slot = getSlots()[ornament.slot];
  const { pos_x: x, pos_y: y, pos_z: z } = ornament;
  if (x === undefined || y === undefined || z === undefined) return slot;
  return { ...slot, x, y, z, angle: Math.atan2(x, z), radius: Math.hypot(x, z) };
}

let cachedSlots: Slot[] | null = null;

/**
 * Ornament attachment points. Ids are defined by SLOT_ROWS (shared with the
 * server); positions add a little deterministic, organic jitter.
 */
export function getSlots(): Slot[] {
  if (cachedSlots) return cachedSlots;
  const rng = createRng(2026);
  const slots: Slot[] = [];
  let id = 0;
  SLOT_ROWS.forEach(([rowY, count], row) => {
    const step = (Math.PI * 2) / count;
    const rowOffset = (row % 2) * 0.5 * step + rng.jitter(0.15);
    for (let i = 0; i < count; i++) {
      const angle = rowOffset + i * step + rng.jitter(step * 0.08);
      const y = rowY + rng.jitter(0.02);
      const radius = 0.88 * silhouetteRadius(y) * (1 + rng.jitter(0.035));
      slots.push({ id, row, angle, radius, y, x: Math.sin(angle) * radius, z: Math.cos(angle) * radius });
      id++;
    }
  });
  cachedSlots = slots;
  return slots;
}
