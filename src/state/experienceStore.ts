import { create } from 'zustand';
import { ORNAMENTS } from '../../supabase/functions/_shared/catalog';
import type { PublicOrnament, SceneMode, SubmissionDraft } from '../types';

export type Phase = 'explore' | 'box' | 'compose' | 'place' | 'hanging' | 'delivered';

export interface Toast {
  id: number;
  title: string;
  body?: string;
  tone?: 'info' | 'error' | 'magic';
}

const freshDraft = (): SubmissionDraft => ({
  kind: 'glass-bauble',
  color: ORNAMENTS['glass-bauble'].colors[0],
  finish: ORNAMENTS['glass-bauble'].finishes[0],
  message: '',
  name: '',
  signature: 'signed',
});

interface ExperienceState {
  phase: Phase;
  introDone: boolean;
  draft: SubmissionDraft;
  composeStartedAt: number | null;
  previewSlot: number | null;
  chosenSlot: number | null;
  /** The ornament being hung (optimistic until the server confirms). */
  hanging: PublicOrnament | null;
  hangError: string | null;
  deliveredId: string | null;
  hoveredId: string | null;
  selectedId: string | null;
  sceneOverride: SceneMode | null;
  sparkleAt: number;
  blizzardUntil: number;
  revealMode: boolean;
  openLetterId: string | null;
  toast: Toast | null;
  /** Ask the camera to swing round to face this angle (radians), e.g. for keyboard users. */
  focusAngle: { angle: number; at: number } | null;

  setPhase(phase: Phase): void;
  finishIntro(): void;
  updateDraft(patch: Partial<SubmissionDraft>): void;
  openBox(): void;
  startCompose(): void;
  setPreviewSlot(slot: number | null): void;
  chooseSlot(slot: number | null): void;
  beginHanging(ornament: PublicOrnament): void;
  hangSucceeded(ornament: PublicOrnament): void;
  hangFailed(message: string): void;
  resetFlow(keepDraft?: boolean): void;
  setHovered(id: string | null): void;
  setSelected(id: string | null): void;
  toggleScene(current: SceneMode): void;
  sparkle(): void;
  blizzard(ms: number): void;
  setRevealMode(on: boolean): void;
  openLetter(id: string | null): void;
  showToast(toast: Omit<Toast, 'id'>): void;
  dismissToast(): void;
  focusOn(angle: number): void;
}

let toastId = 0;

export const useExperience = create<ExperienceState>((set, get) => ({
  phase: 'explore',
  introDone: false,
  draft: freshDraft(),
  composeStartedAt: null,
  previewSlot: null,
  chosenSlot: null,
  hanging: null,
  hangError: null,
  deliveredId: null,
  hoveredId: null,
  selectedId: null,
  sceneOverride: null,
  sparkleAt: 0,
  blizzardUntil: 0,
  revealMode: false,
  openLetterId: null,
  toast: null,
  focusAngle: null,

  setPhase: (phase) => set({ phase }),
  finishIntro: () => set({ introDone: true }),
  updateDraft: (patch) => set({ draft: { ...get().draft, ...patch } }),
  openBox: () =>
    set({
      phase: 'box',
      selectedId: null,
      hoveredId: null,
      hangError: null,
      composeStartedAt: get().composeStartedAt ?? Date.now(),
    }),
  startCompose: () => set({ phase: 'compose' }),
  setPreviewSlot: (previewSlot) => set({ previewSlot }),
  chooseSlot: (chosenSlot) => set({ chosenSlot }),
  beginHanging: (ornament) => set({ phase: 'hanging', hanging: ornament, hangError: null }),
  hangSucceeded: (ornament) =>
    set({
      phase: 'delivered',
      hanging: null,
      deliveredId: ornament.id,
      draft: freshDraft(),
      composeStartedAt: null,
      chosenSlot: null,
      previewSlot: null,
      sparkleAt: performance.now(),
    }),
  hangFailed: (message) => set({ phase: 'place', hanging: null, hangError: message, chosenSlot: null }),
  resetFlow: (keepDraft = true) =>
    set({
      phase: 'explore',
      chosenSlot: null,
      previewSlot: null,
      hanging: null,
      hangError: null,
      ...(keepDraft ? {} : { draft: freshDraft(), composeStartedAt: null }),
    }),
  setHovered: (hoveredId) => {
    if (get().hoveredId !== hoveredId) set({ hoveredId });
  },
  setSelected: (selectedId) => set({ selectedId }),
  toggleScene: (current) => set({ sceneOverride: current === 'night' ? 'day' : 'night' }),
  sparkle: () => set({ sparkleAt: performance.now() }),
  blizzard: (ms) => set({ blizzardUntil: performance.now() + ms }),
  setRevealMode: (revealMode) => set({ revealMode, selectedId: null }),
  openLetter: (openLetterId) => set({ openLetterId }),
  showToast: (toast) => set({ toast: { ...toast, id: ++toastId } }),
  dismissToast: () => set({ toast: null }),
  focusOn: (angle) => set({ focusAngle: { angle, at: performance.now() } }),
}));
