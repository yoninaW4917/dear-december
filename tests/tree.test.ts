import { describe, expect, it } from 'vitest';
import { SLOT_COUNT } from '../supabase/functions/_shared/catalog';
import { DETAIL, generateTree } from '../src/tree/generator';
import { getSlots, silhouetteRadius } from '../src/tree/shape';

describe('ornament slots', () => {
  const slots = getSlots();

  it('match the server-side slot count exactly', () => {
    expect(slots).toHaveLength(SLOT_COUNT);
    expect(slots.map((s) => s.id)).toEqual(Array.from({ length: SLOT_COUNT }, (_, i) => i));
  });

  it('are spaced so ornaments never overlap', () => {
    let min = Infinity;
    let minSameRow = Infinity;
    for (let i = 0; i < slots.length; i++)
      for (let j = i + 1; j < slots.length; j++) {
        const a = slots[i];
        const b = slots[j];
        min = Math.min(min, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z));
        if (a.row === b.row) minSameRow = Math.min(minSameRow, Math.hypot(a.x - b.x, a.z - b.z));
      }
    // Ornaments are ~0.18 wide; rows are ~0.27 apart.
    expect(min).toBeGreaterThan(0.24);
    expect(minSameRow).toBeGreaterThan(0.3);
  });

  it('sit on the tree, inside its silhouette', () => {
    for (const s of slots) {
      expect(s.radius).toBeLessThan(silhouetteRadius(s.y));
      expect(s.radius).toBeGreaterThan(0.6 * silhouetteRadius(s.y));
    }
  });
});

describe('tree generator', () => {
  it('is deterministic and reasonably sized for each detail level', () => {
    const t0 = performance.now();
    const high = generateTree(DETAIL.high);
    const elapsed = performance.now() - t0;
    const low = generateTree(DETAIL.low);
    expect(high.tufts.count).toBeGreaterThan(low.tufts.count);
    expect(high.tufts.count).toBeLessThan(26000);
    expect(high.lights.count).toBeGreaterThan(250);
    expect(Array.from(high.tufts.center.slice(0, 9))).toEqual(Array.from(generateTree({ ...DETAIL.high }).tufts.center.slice(0, 9)));
    console.log(`tufts high=${high.tufts.count} low=${low.tufts.count} lights=${high.lights.count} beads=${high.garland.length / 3} in ${elapsed.toFixed(0)}ms`);
  });
});
