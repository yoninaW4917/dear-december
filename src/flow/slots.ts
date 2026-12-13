import { getSlots, type Slot } from '../tree/shape';

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

const TAU = Math.PI * 2;
const angleDelta = (a: number, b: number) => {
  const d = (((a - b) % TAU) + TAU) % TAU;
  return d > Math.PI ? d - TAU : d;
};

/** How directly a slot faces a viewer standing at (x, z). 1 = straight on. */
export const facing = (slot: Slot, viewX: number, viewZ: number) => {
  const l = Math.hypot(viewX, viewZ) || 1;
  return (Math.sin(slot.angle) * viewX + Math.cos(slot.angle) * viewZ) / l;
};

/** Free, viewer-facing slot nearest to a point on the tree. */
export function nearestFreeSlot(point: Vec3, taken: Set<number>, viewer: Vec3): number | null {
  let best: number | null = null;
  let bestD = Infinity;
  for (const s of getSlots()) {
    if (taken.has(s.id) || facing(s, viewer.x, viewer.z) < 0.1) continue;
    const d = (s.x - point.x) ** 2 + (s.y - point.y) ** 2 + (s.z - point.z) ** 2;
    if (d < bestD) {
      bestD = d;
      best = s.id;
    }
  }
  return best;
}

/** Up to n slots ordered by distance from a slot: the server falls back through them if one was just taken. */
export function slotPreferences(slotId: number, taken: Set<number>, n = 8): number[] {
  const slots = getSlots();
  const origin = slots[slotId];
  return slots
    .filter((s) => !taken.has(s.id) || s.id === slotId)
    .map((s) => ({ id: s.id, d: (s.x - origin.x) ** 2 + (s.y - origin.y) ** 2 + (s.z - origin.z) ** 2 }))
    .sort((a, b) => a.d - b.d)
    .slice(0, n)
    .map((s) => s.id);
}

/** A good first suggestion: a free slot near eye level that faces the given angle. */
export function suggestSlot(taken: Set<number>, viewAngle: number): number | null {
  let best: number | null = null;
  let bestScore = Infinity;
  for (const s of getSlots()) {
    if (taken.has(s.id)) continue;
    const score = Math.abs(angleDelta(s.angle, viewAngle)) * 1.4 + Math.abs(s.y - 2.1) * 0.5;
    if (score < bestScore) {
      bestScore = score;
      best = s.id;
    }
  }
  return best;
}

/**
 * Keyboard navigation between free slots. Left/right walk around the current
 * row (as seen from the front, so "right" moves clockwise on screen), up/down
 * jump to the nearest free slot in the row above or below.
 */
export function stepSlot(current: number | null, direction: 'left' | 'right' | 'up' | 'down', taken: Set<number>, viewAngle: number): number | null {
  const slots = getSlots();
  const free = slots.filter((s) => !taken.has(s.id));
  if (free.length === 0) return null;
  if (current === null) return suggestSlot(taken, viewAngle);
  const from = slots[current];

  if (direction === 'left' || direction === 'right') {
    const sign = direction === 'right' ? 1 : -1;
    let rows = [from.row];
    for (let k = 1; k < 14 && rows.length; k++) {
      const candidates = free.filter((s) => rows.includes(s.row) && s.id !== current);
      if (candidates.length) {
        let best = candidates[0];
        let bestD = Infinity;
        for (const s of candidates) {
          let d = angleDelta(s.angle, from.angle) * sign;
          if (d <= 0) d += TAU;
          if (d < bestD) {
            bestD = d;
            best = s;
          }
        }
        return best.id;
      }
      rows = [from.row - k, from.row + k];
    }
    return current;
  }

  const rowSign = direction === 'up' ? 1 : -1;
  const maxRow = slots[slots.length - 1].row;
  for (let row = from.row + rowSign; row >= 0 && row <= maxRow; row += rowSign) {
    const candidates = free.filter((s) => s.row === row);
    if (!candidates.length) continue;
    let best = candidates[0];
    let bestD = Infinity;
    for (const s of candidates) {
      const d = Math.abs(angleDelta(s.angle, from.angle));
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best.id;
  }
  return current;
}

export const describeSlot = (slotId: number) => {
  const s = getSlots()[slotId];
  const rows = getSlots()[getSlots().length - 1].row + 1;
  const level = s.row < rows / 3 ? 'low on the tree' : s.row < (rows * 2) / 3 ? 'in the middle of the tree' : 'near the top';
  return level;
};
