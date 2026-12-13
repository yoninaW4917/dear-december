import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ORNAMENTS } from '../../supabase/functions/_shared/catalog';
import { audio } from '../audio/engine';
import { useDialog } from '../hooks/useDialog';
import { formatShortDate } from '../lib/time';
import { OrnamentSvg } from '../ornaments/OrnamentSvg';
import { ownerService, toFriendlyError } from '../services';
import { useExperience } from '../state/experienceStore';
import { useTreeStore } from '../state/treeStore';
import type { Letter } from '../types';
import { ArrowLeft, ArrowRight, CloseIcon, WaxSeal } from './icons';

type Stage = 'sealed' | 'opening' | 'open';

function signOff(letter: Letter) {
  if (letter.signature === 'anonymous' || !letter.sender_name) return { name: 'A friend', note: 'who chose to stay anonymous' };
  if (letter.signature === 'secret') return { name: letter.sender_name, note: 'your secret friend, revealed' };
  return { name: letter.sender_name, note: null };
}

interface Props {
  letters: Letter[];
  index: number;
  ownerName: string;
  timeZone: string;
  onIndex(index: number): void;
  onClose(): void;
}

/** Envelope → wax seal → unfolding paper. Opened letters stay open when you page back. */
export function LetterReveal({ letters, index, ownerName, timeZone, onIndex, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const [opened, setOpened] = useState<Set<string>>(() => new Set());
  const [opening, setOpening] = useState<string | null>(null);
  const letter = letters[index];
  useDialog(ref, onClose);
  const stage: Stage = !letter ? 'sealed' : opening === letter.ornament_id ? 'opening' : opened.has(letter.ornament_id) ? 'open' : 'sealed';

  const breakSeal = useCallback(() => {
    if (!letter || stage !== 'sealed') return;
    const id = letter.ornament_id;
    audio.play('seal');
    setOpening(id);
    window.setTimeout(
      () => {
        audio.play('paper');
        setOpened((prev) => new Set(prev).add(id));
        setOpening((current) => (current === id ? null : current));
      },
      reduce ? 150 : 1150,
    );
  }, [letter, stage, reduce]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' && index < letters.length - 1) onIndex(index + 1);
      if (e.key === 'ArrowLeft' && index > 0) onIndex(index - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, letters.length, onIndex]);

  if (!letter) return null;
  const sign = signOff(letter);
  const spec = ORNAMENTS[letter.kind];
  const hung = formatShortDate(new Date(letter.created_at), timeZone);

  return (
    <>
      <motion.div className="backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} style={{ background: 'rgba(5,7,15,0.82)' }} />
      <motion.div
        ref={ref}
        className="reveal"
        role="dialog"
        aria-modal="true"
        aria-label={`Letter ${index + 1} of ${letters.length}`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={(e) => e.target === e.currentTarget && onClose()}
      >
        <button type="button" className="icon-btn dialog-close" onClick={onClose} aria-label="Close the letter">
          <CloseIcon />
        </button>
        <div className="reveal__stage">
          <AnimatePresence mode="wait" initial={false}>
            {stage !== 'open' ? (
              <motion.div
                key={`env-${letter.ornament_id}`}
                className="envelope"
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: 40, rotateX: 12 }}
                animate={stage === 'opening' && !reduce ? { opacity: [1, 1, 0], y: [0, 0, 120], transition: { duration: 1.15, times: [0, 0.6, 1] } } : { opacity: 1, y: 0, rotateX: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              >
                <div className="envelope__back" />
                <motion.div
                  className="envelope__flap"
                  animate={stage === 'opening' && !reduce ? { rotateX: 180, transition: { delay: 0.3, duration: 0.6, ease: [0.65, 0, 0.35, 1] } } : { rotateX: 0 }}
                />
                <div className="envelope__front" />
                <span className="envelope__to">For {ownerName}</span>
                <motion.button
                  type="button"
                  className="envelope__seal"
                  onClick={breakSeal}
                  aria-label={`Break the seal and read the letter${sign.name !== 'A friend' ? ` from ${sign.name}` : ''}`}
                  data-autofocus
                  style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer' }}
                  whileHover={reduce ? undefined : { scale: 1.06 }}
                  whileTap={reduce ? undefined : { scale: 0.95 }}
                  animate={stage === 'opening' && !reduce ? { scale: [1, 1.15, 0], rotate: [0, -8, 20], opacity: [1, 1, 0], transition: { duration: 0.45 } } : { scale: 1 }}
                >
                  <WaxSeal />
                </motion.button>
              </motion.div>
            ) : (
              <motion.article
                key={`paper-${letter.ornament_id}`}
                className="paper"
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: 60, rotateX: -70, scaleY: 0.4 }}
                animate={{ opacity: 1, y: 0, rotateX: 0, scaleY: 1 }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, y: -30, transition: { duration: 0.3 } }}
                transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                tabIndex={-1}
              >
                <header className="paper__head">
                  <div>
                    <p className="eyebrow" style={{ color: 'var(--burgundy-600)', margin: 0 }}>
                      {spec.name} · hung {hung}
                    </p>
                    <h2 className="paper__greeting">Dear {ownerName},</h2>
                  </div>
                  <div className="paper__ornament">
                    <OrnamentSvg kind={letter.kind} color={letter.color} finish={letter.finish} size="100%" />
                  </div>
                </header>
                <p className="paper__body">{letter.body}</p>
                <div className="paper__sign">
                  With love, {sign.name}
                  {sign.note && <small>{sign.note}</small>}
                </div>
              </motion.article>
            )}
          </AnimatePresence>

          <nav className="reveal__nav" aria-label="Letters">
            <button type="button" className="icon-btn" disabled={index === 0} onClick={() => onIndex(index - 1)} aria-label="Previous letter">
              <ArrowLeft />
            </button>
            <span className="reveal__count" aria-live="polite">
              {index + 1} of {letters.length}
            </span>
            {stage === 'sealed' ? (
              <button type="button" className="btn btn--primary btn--small" onClick={breakSeal}>
                Break the seal
              </button>
            ) : (
              <button type="button" className="icon-btn" disabled={index >= letters.length - 1} onClick={() => onIndex(index + 1)} aria-label="Next letter">
                <ArrowRight />
              </button>
            )}
          </nav>
        </div>
      </motion.div>
    </>
  );
}

let letterCache: { seasonId: string; letters: Letter[] } | null = null;

/** The owner's letters on the tree itself (Christmas Day reveal). */
export function TreeLetters({ ownerName }: { ownerName: string }) {
  const openId = useExperience((s) => s.openLetterId);
  const season = useTreeStore((s) => s.season);
  const [letters, setLetters] = useState<Letter[] | null>(letterCache && season && letterCache.seasonId === season.id ? letterCache.letters : null);

  useEffect(() => {
    if (!openId || !season || letters) return;
    let cancelled = false;
    ownerService
      .readLetters(season.id)
      .then((list) => {
        if (cancelled) return;
        const sorted = [...list].sort((a, b) => a.created_at.localeCompare(b.created_at));
        letterCache = { seasonId: season.id, letters: sorted };
        setLetters(sorted);
      })
      .catch((error) => {
        if (cancelled) return;
        useExperience.getState().openLetter(null);
        useExperience.getState().showToast({ title: 'The letters are still sealed', body: toFriendlyError(error).message, tone: 'error' });
      });
    return () => {
      cancelled = true;
    };
  }, [openId, season, letters]);

  const close = useCallback(() => {
    audio.play('close');
    useExperience.getState().openLetter(null);
  }, []);
  const onIndex = useCallback(
    (i: number) => {
      if (!letters?.[i]) return;
      audio.play('click');
      useExperience.getState().openLetter(letters[i].ornament_id);
    },
    [letters],
  );

  if (!openId || !season) return null;
  if (!letters) {
    return (
      <div className="reveal" role="status" aria-live="polite">
        <p className="serif" style={{ fontStyle: 'italic', fontSize: 22 }}>
          Fetching your letters…
        </p>
      </div>
    );
  }
  const index = letters.findIndex((l) => l.ornament_id === openId);
  if (index < 0) {
    return (
      <LetterMissing
        onClose={close}
        text="This ornament’s letter isn’t here — it may have been removed."
      />
    );
  }
  return <LetterReveal letters={letters} index={index} ownerName={ownerName} timeZone={season.timezone} onIndex={onIndex} onClose={close} />;
}

function LetterMissing({ onClose, text }: { onClose(): void; text: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useDialog(ref, onClose);
  return (
    <div ref={ref} className="reveal" role="dialog" aria-modal="true" aria-label="Letter unavailable">
      <div className="state-card__inner">
        <p className="serif" style={{ fontSize: 22 }}>
          {text}
        </p>
        <button type="button" className="btn btn--ghost" onClick={onClose}>
          Back to the tree
        </button>
      </div>
    </div>
  );
}
