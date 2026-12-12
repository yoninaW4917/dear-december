import { useState } from 'react';
import { isDemoMode } from '../config/env';

/** A clear, persistent label whenever the app is not connected to Supabase. */
export function DemoBanner() {
  const [open, setOpen] = useState(false);
  if (!isDemoMode) return null;
  return (
    <>
      <div className="demo-banner" role="note">
        <span>Demo mode · nothing is saved</span>
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          {open ? 'hide' : 'why?'}
        </button>
      </div>
      {open && (
        <div className="notice" style={{ position: 'fixed', zIndex: 50, top: 46, left: '50%', translate: '-50% 0', width: 'min(420px, calc(100vw - 24px))' }}>
          <strong>This preview isn’t connected to a database.</strong> The ornaments you see are samples, and anything you hang lives only
          in this tab until you reload. Add your Supabase URL and anon key (see README) to make the tree real.
        </div>
      )}
    </>
  );
}
