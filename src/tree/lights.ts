import type { LightStyle } from '../types';

/** Bulb colours per light style. */
export const LIGHT_PALETTES: Record<LightStyle, string[]> = {
  warm: ['#ffb066', '#ffc27a', '#ffa95c', '#ffbb70'],
  champagne: ['#ffe4b8', '#fff0d2', '#ffd9a1', '#ffeccc'],
  vintage: ['#ff7f5e', '#ffc65c', '#8fd3c0', '#f59bb0'],
};

/** Average glow tint per light style, for warm light bleeding into needles. */
export const GLOW_TINT: Record<LightStyle, string> = {
  warm: '#ffc68c',
  champagne: '#ffe3bd',
  vintage: '#ffd0a4',
};

/** Fraction of the tree's lights switched on for a given number of ornaments. */
export function litFraction(ornamentCount: number): number {
  return Math.min(1, 0.5 + 0.5 * Math.min(1, ornamentCount / 60));
}
