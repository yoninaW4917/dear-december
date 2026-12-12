import { AnimatePresence, motion } from 'motion/react';
import { useEffect } from 'react';
import { useExperience } from '../state/experienceStore';
import { SparkIcon } from './icons';

export function Toast() {
  const toast = useExperience((s) => s.toast);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => useExperience.getState().dismissToast(), toast.tone === 'error' ? 6500 : 4200);
    return () => window.clearTimeout(id);
  }, [toast]);
  return (
    <div aria-live="polite" aria-atomic="true">
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            className="toast"
            data-tone={toast.tone}
            role={toast.tone === 'error' ? 'alert' : 'status'}
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            onClick={() => useExperience.getState().dismissToast()}
          >
            <SparkIcon className="toast__icon" />
            <div>
              <p className="toast__title">{toast.title}</p>
              {toast.body && <p className="toast__body">{toast.body}</p>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
