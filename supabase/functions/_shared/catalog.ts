/**
 * Shared ornament catalog — the single source of truth for what can be hung
 * on the tree. Imported by the browser app *and* the `submit-ornament` edge
 * function, so it must stay dependency-free and runtime-agnostic.
 */

export const COLOR_KEYS = [
  'burgundy',
  'evergreen',
  'midnight',
  'champagne',
  'ivory',
  'rose',
  'silver',
  'copper',
  'honey',
  'cocoa',
  'frost',
] as const;
export type ColorKey = (typeof COLOR_KEYS)[number];

export const FINISH_KEYS = ['glass', 'satin', 'metallic', 'glitter', 'velvet', 'pearl'] as const;
export type FinishKey = (typeof FINISH_KEYS)[number];

export interface OrnamentKindSpec {
  name: string;
  /** A short line shown in the ornament box. */
  note: string;
  colors: readonly ColorKey[];
  finishes: readonly FinishKey[];
}

const JEWEL: readonly ColorKey[] = ['burgundy', 'evergreen', 'midnight', 'champagne', 'ivory', 'rose', 'silver', 'copper'];

export const ORNAMENTS = {
  'glass-bauble': { name: 'Glass Bauble', note: 'Mouth-blown and full of reflections.', colors: JEWEL, finishes: ['glass', 'satin', 'metallic', 'glitter'] },
  'ribbed-bauble': { name: 'Vintage Kugel', note: 'Ribbed like the old ones from the attic.', colors: JEWEL, finishes: ['glass', 'metallic', 'satin'] },
  'teardrop': { name: 'Victorian Teardrop', note: 'A long, elegant finial drop.', colors: JEWEL, finishes: ['glass', 'metallic', 'glitter'] },
  'golden-star': { name: 'Faceted Star', note: 'For the one who always shines.', colors: ['champagne', 'silver', 'copper', 'ivory', 'burgundy'], finishes: ['metallic', 'glitter', 'glass'] },
  'velvet-bow': { name: 'Velvet Bow', note: 'Tied once, kept forever.', colors: ['burgundy', 'evergreen', 'midnight', 'champagne', 'rose', 'ivory'], finishes: ['velvet', 'satin'] },
  'snowflake': { name: 'Snowflake', note: 'No two are ever alike.', colors: ['frost', 'silver', 'champagne', 'ivory'], finishes: ['glitter', 'metallic', 'glass'] },
  'crescent-moon': { name: 'Crescent Moon', note: 'For late-night talks.', colors: ['champagne', 'silver', 'ivory', 'midnight', 'copper'], finishes: ['metallic', 'glitter', 'satin'] },
  'gingerbread-house': { name: 'Gingerbread House', note: 'Warm windows, iced roof.', colors: ['burgundy', 'evergreen', 'rose', 'ivory', 'midnight'], finishes: ['satin'] },
  'candy-cane': { name: 'Candy Cane', note: 'Striped with a little sweetness.', colors: ['burgundy', 'evergreen', 'champagne', 'rose', 'midnight'], finishes: ['glass', 'satin', 'glitter'] },
  'bell': { name: 'Silver Bell', note: 'Rings when the wind is kind.', colors: ['champagne', 'silver', 'copper', 'burgundy', 'evergreen'], finishes: ['metallic', 'satin', 'glitter'] },
  'tiny-present': { name: 'Tiny Present', note: 'Something small, wrapped with care.', colors: JEWEL, finishes: ['satin', 'metallic', 'glitter', 'velvet'] },
  'heart': { name: 'Glass Heart', note: 'Exactly what it looks like.', colors: ['burgundy', 'rose', 'champagne', 'ivory', 'silver', 'midnight'], finishes: ['glass', 'glitter', 'satin', 'velvet'] },
  'cat': { name: 'Little Cat', note: 'Curled up and judging, lovingly.', colors: ['midnight', 'ivory', 'copper', 'silver', 'champagne'], finishes: ['satin', 'glass', 'velvet'] },
  'teddy-bear': { name: 'Teddy Bear', note: 'Soft, a little worn, much loved.', colors: ['honey', 'cocoa', 'ivory', 'rose'], finishes: ['velvet'] },
  'rocking-horse': { name: 'Rocking Horse', note: 'From a toy shop that no longer exists.', colors: ['ivory', 'burgundy', 'evergreen', 'midnight', 'champagne'], finishes: ['satin', 'metallic'] },
  'envelope': { name: 'Tiny Envelope', note: 'A letter inside a letter.', colors: ['ivory', 'rose', 'champagne', 'evergreen', 'midnight'], finishes: ['satin'] },
  'pearl': { name: 'Pearl Ornament', note: 'Strung with tiny pearls.', colors: ['ivory', 'rose', 'champagne', 'silver', 'midnight'], finishes: ['pearl'] },
  'snow-globe': { name: 'Snow Globe', note: 'A small, quiet winter.', colors: ['champagne', 'burgundy', 'evergreen', 'midnight', 'copper'], finishes: ['glass'] },
  'pinecone': { name: 'Pinecone', note: 'Gathered on a long walk.', colors: ['champagne', 'cocoa', 'silver', 'ivory'], finishes: ['metallic', 'satin', 'glitter'] },
  'mushroom': { name: 'Glass Mushroom', note: 'An old Nordic good-luck charm.', colors: ['burgundy', 'rose', 'champagne', 'evergreen', 'midnight'], finishes: ['glass', 'satin', 'glitter'] },
  'icicle': { name: 'Twisted Icicle', note: 'Caught mid-drip.', colors: ['frost', 'silver', 'champagne', 'rose'], finishes: ['glass', 'glitter', 'metallic'] },
  'lantern': { name: 'Candle Lantern', note: 'A small light to find your way.', colors: ['midnight', 'burgundy', 'evergreen', 'champagne', 'copper'], finishes: ['metallic', 'satin'] },
  'stocking': { name: 'Wool Stocking', note: 'Hung by the chimney with care.', colors: ['burgundy', 'evergreen', 'midnight', 'rose', 'ivory'], finishes: ['velvet', 'satin', 'glitter'] },
  'mitten': { name: 'Knitted Mitten', note: 'One of a pair, the other is yours.', colors: ['burgundy', 'evergreen', 'midnight', 'rose', 'ivory', 'champagne'], finishes: ['velvet', 'satin'] },
  'acorn': { name: 'Gilded Acorn', note: 'Tiny, patient, full of promise.', colors: ['champagne', 'copper', 'cocoa', 'silver'], finishes: ['metallic', 'satin', 'glitter'] },
  'hot-air-balloon': { name: 'Hot-Air Balloon', note: 'For the adventures still ahead.', colors: ['burgundy', 'evergreen', 'midnight', 'champagne', 'rose'], finishes: ['glass', 'satin', 'glitter'] },
} as const satisfies Record<string, OrnamentKindSpec>;

export type OrnamentKind = keyof typeof ORNAMENTS;
export const ORNAMENT_KINDS = Object.keys(ORNAMENTS) as OrnamentKind[];

export function isOrnamentKind(value: unknown): value is OrnamentKind {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(ORNAMENTS, value);
}

export function kindAllowsColor(kind: OrnamentKind, color: string): color is ColorKey {
  return (ORNAMENTS[kind].colors as readonly string[]).includes(color);
}

export function kindAllowsFinish(kind: OrnamentKind, finish: string): finish is FinishKey {
  return (ORNAMENTS[kind].finishes as readonly string[]).includes(finish);
}

/**
 * Ornament attachment rows on the tree: [height, slot count]. Hard-coded
 * integers (not computed) so every device and the server agree on exactly
 * which slot ids exist. Slot ids run row by row from the bottom.
 */
export const SLOT_ROWS: readonly (readonly [number, number])[] = [
  [0.78, 26],
  [1.07, 24],
  [1.36, 22],
  [1.65, 21],
  [1.94, 19],
  [2.22, 17],
  [2.5, 16],
  [2.78, 14],
  [3.05, 12],
  [3.33, 11],
  [3.6, 9],
  [3.86, 7],
  [4.13, 5],
  [4.39, 4],
];
export const SLOT_COUNT = SLOT_ROWS.reduce((sum, [, count]) => sum + count, 0);

export const SIGNATURES = ['signed', 'secret', 'anonymous'] as const;
export type Signature = (typeof SIGNATURES)[number];

export const LIMITS = {
  messageMin: 1,
  messageMax: 1000,
  nameMax: 40,
  /** Preferred slots a visitor may send, nearest first. */
  slotPreferences: 8,
  /** Faster than this (ms) between opening the box and hanging = a bot. */
  minComposeMs: 2500,
} as const;
