import { motion, useReducedMotion } from 'motion/react';
import { lazy, Suspense, useCallback, useRef } from 'react';
import { ORNAMENTS, ORNAMENT_KINDS, kindAllowsColor, kindAllowsFinish } from '../../supabase/functions/_shared/catalog';
import { audio } from '../audio/engine';
import { useDialog } from '../hooks/useDialog';
import { COLORS, FINISHES } from '../ornaments/palette';
import { OrnamentSvg } from '../ornaments/OrnamentSvg';
import { useExperience } from '../state/experienceStore';
import type { OrnamentKind } from '../types';
import { ArrowRight, CloseIcon } from './icons';

const OrnamentPreview3D = lazy(() => import('./OrnamentPreview3D'));

export function OrnamentBox({ ownerName, allow3D }: { ownerName: string; allow3D: boolean }) {
  const draft = useExperience((s) => s.draft);
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const close = useCallback(() => {
    audio.play('close');
    useExperience.getState().resetFlow(true);
  }, []);
  useDialog(ref, close);
  const spec = ORNAMENTS[draft.kind];

  const choose = (kind: OrnamentKind) => {
    const next = ORNAMENTS[kind];
    useExperience.getState().updateDraft({
      kind,
      color: kindAllowsColor(kind, draft.color) ? draft.color : next.colors[0],
      finish: kindAllowsFinish(kind, draft.finish) ? draft.finish : next.finishes[0],
    });
    audio.play('select');
  };

  const onGridKey = (e: React.KeyboardEvent) => {
    const keys: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 4, ArrowUp: -4 };
    if (!(e.key in keys)) return;
    e.preventDefault();
    const i = ORNAMENT_KINDS.indexOf(draft.kind);
    const next = Math.min(ORNAMENT_KINDS.length - 1, Math.max(0, i + keys[e.key]));
    choose(ORNAMENT_KINDS[next]);
    ref.current?.querySelector<HTMLElement>(`[data-kind="${ORNAMENT_KINDS[next]}"]`)?.focus();
  };

  return (
    <>
      <motion.div className="backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close} />
      <motion.div
        ref={ref}
        className="box"
        role="dialog"
        aria-modal="true"
        aria-labelledby="box-title"
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 60, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={reduce ? { opacity: 0 } : { opacity: 0, y: 40, scale: 0.97, transition: { duration: 0.35 } }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="box__shell" />
        {!reduce && (
          <motion.div
            className="box__lid"
            initial={{ rotateX: 0, y: 0, opacity: 1 }}
            animate={{ rotateX: -112, y: -30, opacity: 0, transition: { delay: 0.55, duration: 1.1, ease: [0.65, 0, 0.35, 1] } }}
            aria-hidden
          >
            <div className="box__label">
              <span className="eyebrow">Dear December</span>
              <span className="display">The Ornament Box</span>
              <span className="eyebrow" style={{ letterSpacing: '0.24em', opacity: 0.7 }}>
                No. 26 · Handled with care
              </span>
            </div>
          </motion.div>
        )}

        <header className="box__header">
          <div>
            <p className="eyebrow">Choose one to hang</p>
            <h2 id="box-title" className="box__title">
              The Ornament Box
            </h2>
          </div>
          <button type="button" className="icon-btn" onClick={close} aria-label="Close the ornament box">
            <CloseIcon />
          </button>
        </header>

        <div className="box__body">
          <div className="box__grid-wrap">
            <div className="box__grid" role="listbox" aria-label="Ornaments" aria-activedescendant={`kind-${draft.kind}`} onKeyDown={onGridKey}>
              {ORNAMENT_KINDS.map((kind, i) => {
                const k = ORNAMENTS[kind];
                const selected = kind === draft.kind;
                const color = selected ? draft.color : k.colors[i % k.colors.length];
                const finish = selected ? draft.finish : k.finishes[0];
                return (
                  <motion.button
                    key={kind}
                    id={`kind-${kind}`}
                    data-kind={kind}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    tabIndex={selected ? 0 : -1}
                    className="compartment"
                    onClick={() => {
                      choose(kind);
                      // Stacked (phone) layout: bring the preview back into view.
                      const body = ref.current?.querySelector<HTMLElement>('.box__body');
                      if (body && body.scrollTop > 0 && window.matchMedia('(max-width: 860px)').matches) {
                        body.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
                      }
                    }}
                    onPointerEnter={() => audio.play('hover')}
                    initial={reduce ? false : { opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0, transition: { delay: 0.9 + i * 0.025, duration: 0.6, ease: [0.22, 1, 0.36, 1] } }}
                  >
                    <OrnamentSvg kind={kind} color={color} finish={finish} size="62%" />
                    <span className="compartment__name">{k.name}</span>
                  </motion.button>
                );
              })}
            </div>
          </div>

          <aside className="box__detail" aria-label="Customise your ornament">
            <div className="preview">
              {allow3D ? (
                <Suspense fallback={<OrnamentSvg kind={draft.kind} color={draft.color} finish={draft.finish} />}>
                  <OrnamentPreview3D kind={draft.kind} color={draft.color} finish={draft.finish} />
                  <span className="preview__hint">Drag to turn</span>
                </Suspense>
              ) : (
                <OrnamentSvg kind={draft.kind} color={draft.color} finish={draft.finish} />
              )}
            </div>
            <div>
              <h3 className="detail__name">{spec.name}</h3>
              <p className="detail__note">{spec.note}</p>
            </div>
            <fieldset className="swatches" aria-label="Colour">
              <legend className="eyebrow field-label">Colour · {COLORS[draft.color].label}</legend>
              {spec.colors.map((c) => (
                <label key={c} className="swatch" style={{ background: `radial-gradient(circle at 35% 30%, ${COLORS[c].light}, ${COLORS[c].base} 55%, ${COLORS[c].deep})` }} title={COLORS[c].label}>
                  <input
                    type="radio"
                    name="ornament-colour"
                    value={c}
                    checked={draft.color === c}
                    onChange={() => {
                      useExperience.getState().updateDraft({ color: c });
                      audio.play('click');
                    }}
                    aria-label={COLORS[c].label}
                  />
                </label>
              ))}
            </fieldset>
            <fieldset className="pills" aria-label="Finish">
              <legend className="eyebrow field-label">Finish</legend>
              {spec.finishes.map((f) => (
                <label key={f} className="pill" title={FINISHES[f].note}>
                  <input
                    type="radio"
                    name="ornament-finish"
                    value={f}
                    checked={draft.finish === f}
                    onChange={() => {
                      useExperience.getState().updateDraft({ finish: f });
                      audio.play('click');
                    }}
                  />
                  {FINISHES[f].label}
                </label>
              ))}
            </fieldset>
            <div className="box__actions">
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => {
                  audio.play('paper');
                  useExperience.getState().startCompose();
                }}
              >
                Write to {ownerName} <ArrowRight width={16} height={16} />
              </button>
            </div>
          </aside>
        </div>
      </motion.div>
    </>
  );
}
