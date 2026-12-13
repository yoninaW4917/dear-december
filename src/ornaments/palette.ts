import type { ColorKey, FinishKey } from '../types';

export interface ColorSpec {
  label: string;
  /** Base colour. */
  base: string;
  /** Lighter tone for highlights in illustrations. */
  light: string;
  /** Deeper tone for shading in illustrations. */
  deep: string;
}

export const COLORS: Record<ColorKey, ColorSpec> = {
  burgundy: { label: 'Burgundy', base: '#7a2533', light: '#b04a59', deep: '#3e0f19' },
  evergreen: { label: 'Evergreen', base: '#1f4a3a', light: '#3f7a62', deep: '#0b2219' },
  midnight: { label: 'Midnight', base: '#1d2a4d', light: '#46598c', deep: '#0a1024' },
  champagne: { label: 'Champagne', base: '#d2b06c', light: '#f1dca7', deep: '#8a6a30' },
  ivory: { label: 'Ivory', base: '#efe6d3', light: '#fffaf0', deep: '#b9ab90' },
  rose: { label: 'Dusty Rose', base: '#c48a86', light: '#e8bcb6', deep: '#7d4d4b' },
  silver: { label: 'Silver', base: '#c3c8cf', light: '#f2f4f7', deep: '#7c838d' },
  copper: { label: 'Copper', base: '#b5683f', light: '#e09a6f', deep: '#6b3517' },
  honey: { label: 'Honey', base: '#c38a4e', light: '#e6b77f', deep: '#7a4f22' },
  cocoa: { label: 'Cocoa', base: '#6b4630', light: '#9b6f52', deep: '#3a2215' },
  frost: { label: 'Frost', base: '#dfe9f0', light: '#ffffff', deep: '#97aebd' },
};

export const FINISHES: Record<FinishKey, { label: string; note: string }> = {
  glass: { label: 'Glass', note: 'Glossy and reflective' },
  satin: { label: 'Satin', note: 'Soft, low sheen' },
  metallic: { label: 'Metallic', note: 'Polished mirror shine' },
  glitter: { label: 'Glitter', note: 'Catches every light' },
  velvet: { label: 'Velvet', note: 'Plush and matte' },
  pearl: { label: 'Pearl', note: 'Iridescent lustre' },
};

/** Fixed accent colours used for caps, ribbons and trims. */
export const ACCENT = {
  gold: '#d9b56e',
  goldDeep: '#8f6b2c',
  ivory: '#f4ecdc',
  ink: '#1a1410',
  ginger: '#a8652f',
  gingerDeep: '#6d3c17',
  window: '#ffcf7a',
  wood: '#5a3a22',
};
