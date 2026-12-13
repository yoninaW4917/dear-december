import { useEffect, useState } from 'react';
import { ownerService } from '../services';
import type { OwnerSession } from '../services/types';

export interface OwnerState {
  loading: boolean;
  session: OwnerSession | null;
  isOwner: boolean;
  /** The database couldn't be asked (offline, for example), so ownership is unknown. */
  failed: boolean;
}

/** Current auth session and whether the database says it's the tree owner. */
export function useOwnerSession(): OwnerState & { refresh(): void } {
  const [state, setState] = useState<OwnerState>({ loading: true, session: null, isOwner: false, failed: false });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const check = async (session: OwnerSession | null) => {
      if (!session) {
        if (!cancelled) setState({ loading: false, session: null, isOwner: false, failed: false });
        return;
      }
      try {
        const isOwner = await ownerService.isOwner();
        if (!cancelled) setState({ loading: false, session, isOwner, failed: false });
      } catch {
        if (!cancelled) setState({ loading: false, session, isOwner: false, failed: true });
      }
    };
    void ownerService.getSession().then(check);
    const off = ownerService.onAuthChange((s) => void check(s));
    return () => {
      cancelled = true;
      off();
    };
  }, [tick]);

  return { ...state, refresh: () => setTick((t) => t + 1) };
}
