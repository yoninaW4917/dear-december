import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useMemo, useRef } from 'react';
import { ORNAMENTS } from '../../supabase/functions/_shared/catalog';
import { audio } from '../audio/engine';
import { hangOrnament } from '../flow/hang';
import { describeSlot, stepSlot } from '../flow/slots';
import { view } from '../flow/view';
import { OrnamentSvg } from '../ornaments/OrnamentSvg';
import { useExperience } from '../state/experienceStore';
import { useTreeStore } from '../state/treeStore';
import { getSlots } from '../tree/shape';
import { ArrowLeft } from './icons';

const KEYS: Record<string, 'left' | 'right' | 'up' | 'down'> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
};

const coarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

export function PlacementBar({ ownerName }: { ownerName: string }) {
  const phase = useExperience((s) => s.phase);
  const draft = useExperience((s) => s.draft);
  const chosen = useExperience((s) => s.chosenSlot);
  const hangError = useExperience((s) => s.hangError);
  const ornaments = useTreeStore((s) => s.ornaments);
  const taken = useMemo(() => new Set(ornaments.map((o) => o.slot)), [ornaments]);
  const bumped = useRef(false);
  const reduce = useReducedMotion();
  const hangBtn = useRef<HTMLButtonElement>(null);
  const hanging = phase === 'hanging';
  const spec = ORNAMENTS[draft.kind];

  // Someone else hung an ornament on the chosen spot while we were deciding.
  useEffect(() => {
    if (chosen !== null && taken.has(chosen) && phase === 'place') {
      bumped.current = true;
      useExperience.getState().chooseSlot(null);
    }
  }, [chosen, taken, phase]);

  useEffect(() => {
    if (chosen !== null && !taken.has(chosen)) {
      bumped.current = false;
      hangBtn.current?.focus({ preventScroll: true });
    }
  }, [chosen, taken]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useExperience.getState();
      if (s.phase !== 'place') return;
      const target = e.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        audio.play('close');
        s.setPhase('compose');
        return;
      }
      const dir = KEYS[e.key];
      if (!dir) return;
      e.preventDefault();
      const next = stepSlot(s.chosenSlot, dir, taken, view.azimuth);
      if (next === null || next === s.chosenSlot) return;
      audio.play('hover');
      s.chooseSlot(next);
      s.focusOn(getSlots()[next].angle);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [taken]);

  const title = hanging ? 'Hanging it with care…' : chosen !== null ? 'Hang it here?' : 'Choose a spot on the tree';
  const sub = hanging
    ? `Tying the ribbon on ${ownerName}’s tree.`
    : chosen !== null
      ? `Your ${spec.name.toLowerCase()} will hang ${describeSlot(chosen)}. Tap another branch to move it.`
      : bumped.current
        ? 'Someone just hung an ornament on that branch — pick another glowing spot.'
        : coarse
          ? 'Tap one of the glowing branches. Drag to turn the tree.'
          : 'Click a glowing branch, or use the arrow keys and Enter.';

  return (
    <motion.section
      className="placebar"
      aria-label="Choose where your ornament hangs"
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, y: 30 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
    >
      {hangError && (
        <p className="placebar__error" role="alert">
          {hangError}
        </p>
      )}
      <div className="placebar__row">
        <div className="placebar__ornament">
          <OrnamentSvg kind={draft.kind} color={draft.color} finish={draft.finish} size="100%" />
        </div>
        <div className="placebar__text" aria-live="polite">
          <p className="placebar__title">{title}</p>
          <p className="placebar__sub">{sub}</p>
        </div>
      </div>
      <div className="placebar__actions">
        <button
          type="button"
          className="btn btn--ghost btn--small"
          disabled={hanging}
          onClick={() => {
            audio.play('close');
            useExperience.getState().setPhase('compose');
          }}
        >
          <ArrowLeft width={15} height={15} /> Letter
        </button>
        <button
          ref={hangBtn}
          type="button"
          className="btn btn--primary"
          disabled={chosen === null || hanging}
          aria-busy={hanging}
          onClick={() => chosen !== null && hangOrnament(chosen)}
        >
          {hanging ? 'Hanging…' : 'Hang my ornament'}
        </button>
      </div>
    </motion.section>
  );
}
