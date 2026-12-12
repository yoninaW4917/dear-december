import { motion, useReducedMotion } from 'motion/react';
import { useCallback, useMemo, useRef } from 'react';
import { ORNAMENTS } from '../../supabase/functions/_shared/catalog';
import { audio } from '../audio/engine';
import { isDemoMode } from '../config/env';
import { useDialog } from '../hooks/useDialog';
import { shareTree } from '../lib/share';
import { unlockPhrase } from '../lib/time';
import { useExperience } from '../state/experienceStore';
import { useTreeStore } from '../state/treeStore';
import { ShareIcon, WaxSeal } from './icons';

function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 36 }, (_, i) => ({
        left: `${(i * 37) % 100}%`,
        x: `${((i * 53) % 40) - 20}vw`,
        d: `${2.2 + ((i * 7) % 10) / 6}s`,
        delay: `${((i * 13) % 10) / 14}s`,
        size: 3 + ((i * 5) % 5),
      })),
    [],
  );
  return (
    <div className="confetti" aria-hidden>
      {pieces.map((p, i) => (
        <i key={i} style={{ left: p.left, width: p.size, height: p.size, animationDelay: p.delay, ['--x' as string]: p.x, ['--d' as string]: p.d }} />
      ))}
    </div>
  );
}

export function Celebration({ ownerName, confetti }: { ownerName: string; confetti: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const deliveredId = useExperience((s) => s.deliveredId);
  const ornament = useTreeStore((s) => s.ornaments.find((o) => o.id === deliveredId));
  const season = useTreeStore((s) => s.season);
  const close = useCallback(() => useExperience.getState().resetFlow(false), []);
  useDialog(ref, close);
  const name = ornament ? ORNAMENTS[ornament.kind].name.toLowerCase() : 'ornament';
  const unlock = season ? unlockPhrase(new Date(season.unlock_at), season.timezone) : 'Christmas Day';

  return (
    <>
      {confetti && !reduce && <Confetti />}
      <motion.div
        ref={ref}
        className="celebrate"
        role="dialog"
        aria-modal="false"
        aria-labelledby="celebrate-title"
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 50, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={reduce ? { opacity: 0 } : { opacity: 0, y: 40 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1], delay: reduce ? 0 : 0.25 }}
      >
        <motion.div
          className="celebrate__seal"
          initial={reduce ? false : { scale: 1.8, opacity: 0, rotate: -20 }}
          animate={{ scale: 1, opacity: 1, rotate: 0 }}
          transition={{ delay: reduce ? 0 : 0.55, type: 'spring', stiffness: 260, damping: 16 }}
        >
          <WaxSeal />
        </motion.div>
        <p className="eyebrow" style={{ color: 'var(--burgundy-600)' }}>
          Delivered
        </p>
        <h2 id="celebrate-title">Thank you, truly.</h2>
        <p>
          Your {name} is hanging on {ownerName}’s tree. The letter stays sealed until {unlock}.
        </p>
        {isDemoMode && <p className="celebrate__demo">Demo mode: this ornament lives only in this tab and disappears when you leave.</p>}
        <div className="celebrate__actions">
          <button
            type="button"
            className="btn btn--ghost btn--small"
            onClick={async () => {
              audio.play('click');
              const result = await shareTree(ownerName);
              if (result === 'copied') useExperience.getState().showToast({ title: 'Link copied', body: 'Pass it on to someone who should hang one too.' });
            }}
          >
            <ShareIcon width={15} height={15} /> Share the tree
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--small"
            onClick={() => {
              audio.play('open');
              useExperience.getState().resetFlow(false);
              useExperience.getState().openBox();
            }}
          >
            Hang another
          </button>
          <button type="button" className="btn btn--primary btn--small" data-autofocus onClick={close}>
            Back to the tree
          </button>
        </div>
      </motion.div>
    </>
  );
}
