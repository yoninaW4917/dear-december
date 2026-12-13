/**
 * Submission validation shared by the edge function (authoritative) and the
 * browser (for friendly, instant feedback). Pure TypeScript, no runtime APIs.
 */
import {
  LIMITS,
  SIGNATURES,
  SLOT_COUNT,
  isOrnamentKind,
  kindAllowsColor,
  kindAllowsFinish,
  type ColorKey,
  type FinishKey,
  type OrnamentKind,
  type Signature,
} from './catalog.ts';

export interface CleanSubmission {
  kind: OrnamentKind;
  color: ColorKey;
  finish: FinishKey;
  slots: number[];
  message: string;
  /** Name kept with the private letter (null when anonymous). */
  senderName: string | null;
  /** Name shown publicly on the tree (only when signed). */
  displayName: string | null;
  signature: Signature;
}

export type ValidationResult =
  | { ok: true; value: CleanSubmission }
  | { ok: false; error: string; field?: string };

// C0/C1 control characters except tab (\t) and newline (\n); also bidi overrides
// and zero-width characters that are commonly abused to disguise text.
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;
const URL_PATTERN = /(https?:\/\/|www\.)\S+/gi;

export function sanitizeText(input: string, multiline: boolean): string {
  let text = input.normalize('NFC').replace(/\r\n?/g, '\n').replace(/\t/g, ' ').replace(CONTROL, '');
  if (multiline) {
    text = text
      .split('\n')
      .map((line) => line.replace(/ {2,}/g, ' ').trimEnd())
      .join('\n')
      .replace(/\n{3,}/g, '\n\n');
  } else {
    text = text.replace(/\s+/g, ' ');
  }
  return text.trim();
}

/** Length in user-perceived characters, so emoji count once. */
export function visibleLength(text: string): number {
  return Array.from(text).length;
}

function looksLikeSpam(message: string): string | null {
  const links = message.match(URL_PATTERN)?.length ?? 0;
  if (links > 2) return 'Please keep links to two or fewer.';
  if (/(.)\1{24,}/u.test(message)) return 'That looks like a keyboard got stuck.';
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function validateSubmission(raw: unknown): ValidationResult {
  if (!isRecord(raw)) return { ok: false, error: 'Malformed request.' };

  const { kind, color, finish, slots, message, name, signature } = raw;

  if (!isOrnamentKind(kind)) return { ok: false, error: 'Unknown ornament.', field: 'kind' };
  if (typeof color !== 'string' || !kindAllowsColor(kind, color)) {
    return { ok: false, error: 'That colour is not available for this ornament.', field: 'color' };
  }
  if (typeof finish !== 'string' || !kindAllowsFinish(kind, finish)) {
    return { ok: false, error: 'That finish is not available for this ornament.', field: 'finish' };
  }

  if (!Array.isArray(slots) || slots.length === 0 || slots.length > LIMITS.slotPreferences) {
    return { ok: false, error: 'Choose a spot on the tree.', field: 'slots' };
  }
  const cleanSlots: number[] = [];
  for (const slot of slots) {
    if (typeof slot !== 'number' || !Number.isInteger(slot) || slot < 0 || slot >= SLOT_COUNT) {
      return { ok: false, error: 'That spot is not on the tree.', field: 'slots' };
    }
    if (!cleanSlots.includes(slot)) cleanSlots.push(slot);
  }

  if (typeof message !== 'string') return { ok: false, error: 'Write a little message first.', field: 'message' };
  const cleanMessage = sanitizeText(message, true);
  const length = visibleLength(cleanMessage);
  if (length < LIMITS.messageMin) return { ok: false, error: 'Write a little message first.', field: 'message' };
  if (length > LIMITS.messageMax) {
    return { ok: false, error: `Messages can be up to ${LIMITS.messageMax} characters.`, field: 'message' };
  }
  const spam = looksLikeSpam(cleanMessage);
  if (spam) return { ok: false, error: spam, field: 'message' };

  if (typeof signature !== 'string' || !(SIGNATURES as readonly string[]).includes(signature)) {
    return { ok: false, error: 'Choose how to sign your letter.', field: 'signature' };
  }
  const sig = signature as Signature;

  let cleanName: string | null = null;
  if (sig !== 'anonymous') {
    if (typeof name !== 'string') return { ok: false, error: 'Add your name, or choose to stay anonymous.', field: 'name' };
    cleanName = sanitizeText(name, false);
    if (visibleLength(cleanName) === 0) {
      return { ok: false, error: 'Add your name, or choose to stay anonymous.', field: 'name' };
    }
    if (visibleLength(cleanName) > LIMITS.nameMax) {
      return { ok: false, error: `Names can be up to ${LIMITS.nameMax} characters.`, field: 'name' };
    }
  }

  return {
    ok: true,
    value: {
      kind,
      color,
      finish,
      slots: cleanSlots,
      message: cleanMessage,
      senderName: cleanName,
      displayName: sig === 'signed' ? cleanName : null,
      signature: sig,
    },
  };
}
