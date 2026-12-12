import type { ReactNode } from 'react';
import { ORNAMENTS } from '../../supabase/functions/_shared/catalog';
import { downloadText, toCsv } from '../lib/csv';
import { COLORS, FINISHES } from '../ornaments/palette';
import { ownerService, toFriendlyError } from '../services';
import { useExperience } from '../state/experienceStore';
import type { OwnerOrnament, OwnerOrnamentList } from '../types';

export const toast = (title: string, body?: string, tone: 'info' | 'error' | 'magic' = 'info') => useExperience.getState().showToast({ title, body, tone });
export const fail = (error: unknown) => toast('That didn’t work', toFriendlyError(error).message, 'error');

export function greeting(date = new Date()) {
  const h = date.getHours();
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export function signatureLabel(o: Pick<OwnerOrnament, 'signature' | 'display_name' | 'sender_name'>, unlocked: boolean) {
  if (o.signature === 'anonymous') return { name: 'Anonymous', tag: 'Anonymous' };
  if (o.signature === 'secret') return { name: unlocked && o.sender_name ? o.sender_name : 'A secret friend', tag: unlocked ? 'Was secret' : 'Secret' };
  return { name: o.display_name ?? o.sender_name ?? 'Someone', tag: 'Signed' };
}

export function timeZones(): string[] {
  try {
    const list = Intl.supportedValuesOf('timeZone');
    if (list.length) return list;
  } catch {
    /* older browsers */
  }
  return ['America/Toronto', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Vancouver', 'America/Los_Angeles', 'Europe/London', 'Europe/Paris', 'Asia/Shanghai', 'Asia/Tokyo', 'Australia/Sydney', 'UTC'];
}

export interface ConfirmState {
  title: string;
  body: ReactNode;
  action: string;
  danger?: boolean;
  run(): Promise<void>;
}

// ─── Export ─────────────────────────────────────────────────────────────────
export function exportRows(list: OwnerOrnamentList) {
  return list.ornaments.map((o) => ({
    id: o.id,
    hung_at: o.created_at,
    ornament: ORNAMENTS[o.kind].name,
    colour: COLORS[o.color].label,
    finish: FINISHES[o.finish].label,
    slot: o.slot,
    signature: o.signature,
    shown_as: o.display_name ?? '',
    sender_name: o.sender_name ?? '',
    message: o.message ?? (list.unlocked ? '' : '(sealed until unlock)'),
    message_length: o.message_length,
    device: o.client_summary ?? '',
  }));
}

export async function exportSeason(seasonId: string, format: 'json' | 'csv') {
  const list = await ownerService.listOrnaments(seasonId);
  const rows = exportRows(list);
  const base = `dear-december-${list.season.year}${list.unlocked ? '' : '-sealed'}`;
  if (format === 'json') {
    const payload = { exported_at: new Date().toISOString(), season: list.season, letters_unlocked: list.unlocked, ornaments: rows };
    downloadText(`${base}.json`, JSON.stringify(payload, null, 2), 'application/json');
  } else {
    downloadText(
      `${base}.csv`,
      toCsv(rows, [
        { key: 'hung_at', label: 'Hung at (UTC)' },
        { key: 'ornament', label: 'Ornament' },
        { key: 'colour', label: 'Colour' },
        { key: 'finish', label: 'Finish' },
        { key: 'signature', label: 'Signature' },
        { key: 'shown_as', label: 'Shown on tree as' },
        { key: 'sender_name', label: 'Sender name' },
        { key: 'message', label: 'Message' },
        { key: 'message_length', label: 'Message length' },
        { key: 'device', label: 'Device' },
        { key: 'slot', label: 'Slot' },
        { key: 'id', label: 'ID' },
      ]),
      'text/csv;charset=utf-8',
    );
  }
  toast('Export ready', `${rows.length} ornaments from ${list.season.title}.`);
}
