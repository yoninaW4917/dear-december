import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { audio } from '../audio/engine';
import { useExperience } from '../state/experienceStore';

const TITLE = 'Dear December';

/** The opening title card. Fades away as the tree lights up; a tap skips it. */
export function Intro({ ownerName, christmas }: { ownerName: string; christmas: boolean }) {
  const introDone = useExperience((s) => s.introDone);
  const [dismissed, setDismissed] = useState(false);
  const visible = !introDone && !dismissed;

  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') setDismissed(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className="intro"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 1.4, ease: [0.65, 0, 0.35, 1] } }}
          onClick={() => {
            audio.unlock();
            setDismissed(true);
          }}
          aria-label="Welcome"
        >
          <div>
            <motion.p
              className="eyebrow intro__kicker"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0, transition: { delay: 0.3, duration: 1.2 } }}
            >
              {christmas ? `Merry Christmas from ${ownerName}’s tree` : `A little Christmas tree for ${ownerName}`}
            </motion.p>
            <h1 className="display intro__title" aria-label={TITLE}>
              {TITLE.split('').map((ch, i) => (
                <motion.span
                  key={i}
                  aria-hidden
                  initial={{ opacity: 0, y: 24, filter: 'blur(8px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)', transition: { delay: 0.5 + i * 0.055, duration: 1.1, ease: [0.22, 1, 0.36, 1] } }}
                >
                  {ch === ' ' ? '\u00a0' : ch}
                </motion.span>
              ))}
            </h1>
            <motion.p
              className="intro__tagline"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { delay: 1.6, duration: 1.4 } }}
            >
              Little ornaments. Lovely people. A December to remember.
            </motion.p>
          </div>
          <motion.span className="eyebrow intro__skip" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 2.4 } }}>
            Tap to step inside
          </motion.span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
