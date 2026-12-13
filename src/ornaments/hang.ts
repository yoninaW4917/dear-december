import type { OrnamentKind } from '../types';

/** How each kind hangs: wire length (world units) and model offset (illustration units). */
export const HANG: Partial<Record<OrnamentKind, { wire: number; offset: [number, number] }>> = {
  'candy-cane': { wire: 0, offset: [-9, 23.5] },
};
export const DEFAULT_HANG = { wire: 0.045, offset: [0, 0] as [number, number] };
