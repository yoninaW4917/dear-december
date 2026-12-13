import { create } from 'zustand';

export interface Burst {
  id: number;
  position: [number, number, number];
  start: number;
  color: string;
  count: number;
}

let nextId = 0;

/** Short-lived sparkle bursts (new ornaments, gifts, wishes). */
export const useBursts = create<{ bursts: Burst[]; add(position: [number, number, number], color?: string, count?: number): void; prune(): void }>((set, get) => ({
  bursts: [],
  add: (position, color = '#ffd28a', count = 70) =>
    set({ bursts: [...get().bursts.slice(-5), { id: ++nextId, position, color, count, start: performance.now() }] }),
  prune: () => {
    const now = performance.now();
    const alive = get().bursts.filter((b) => now - b.start < 2400);
    if (alive.length !== get().bursts.length) set({ bursts: alive });
  },
}));

