import { audio } from '../audio/engine';
import { botFields } from './botFields';
import { treeService, toFriendlyError } from '../services';
import { useExperience } from '../state/experienceStore';
import { useTreeStore } from '../state/treeStore';
import { getSlots } from '../tree/shape';
import { useBursts } from '../scene/burstStore';
import { COLORS } from '../ornaments/palette';
import type { PublicOrnament } from '../types';
import { slotPreferences } from './slots';

/**
 * Hang the drafted ornament at a slot: show it optimistically, submit the
 * ornament and its letter in one request, then confirm or roll back.
 */
export async function hangOrnament(slot: number) {
  const exp = useExperience.getState();
  const tree = useTreeStore.getState();
  if (!tree.season || exp.phase === 'hanging') return;
  const { draft } = exp;
  const taken = new Set(tree.ornaments.map((o) => o.slot));
  const name = draft.signature === 'anonymous' ? null : draft.name.trim() || null;

  const pending: PublicOrnament = {
    id: `pending-${slot}-${Date.now()}`,
    season_id: tree.season.id,
    slot,
    kind: draft.kind,
    color: draft.color,
    finish: draft.finish,
    display_name: draft.signature === 'signed' ? name : null,
    created_at: new Date().toISOString(),
  };
  exp.beginHanging(pending);
  audio.play('hang');

  const startedAt = performance.now();
  try {
    const saved = await treeService.submit({
      kind: draft.kind,
      color: draft.color,
      finish: draft.finish,
      message: draft.message,
      name,
      signature: draft.signature,
      slots: slotPreferences(slot, taken),
      composeMs: Date.now() - (exp.composeStartedAt ?? Date.now()),
      website: botFields.website,
      turnstileToken: botFields.turnstileToken ?? undefined,
    });
    // Let the drop-in animation land before the celebration.
    const wait = Math.max(0, 1100 - (performance.now() - startedAt));
    await new Promise((r) => setTimeout(r, wait));
    useTreeStore.getState().addOrnament(saved);
    useExperience.getState().hangSucceeded(saved);
    botFields.turnstileToken = null;
    const s = getSlots()[saved.slot];
    useBursts.getState().add([s.x, s.y - 0.1, s.z], COLORS[saved.color].light, 46);
    audio.play('delivered');
  } catch (error) {
    const friendly = toFriendlyError(error, 'The ornament slipped. Please try again.');
    useExperience.getState().hangFailed(friendly.message);
    audio.play('close');
  }
}
