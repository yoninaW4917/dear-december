import { useEffect } from 'react';
import { treeService } from '../services';
import { toFriendlyError } from '../services/errors';
import { useTreeStore } from '../state/treeStore';

/** Loads the tree and keeps it in sync in real time (with a refresh on return). */
export function useTreeData() {
  useEffect(() => {
    let cancelled = false;
    const store = useTreeStore.getState();

    const load = async (quiet = false) => {
      if (!quiet) store.setLoading();
      try {
        const snapshot = await treeService.loadTree();
        if (!cancelled) useTreeStore.getState().setSnapshot(snapshot);
      } catch (error) {
        if (!cancelled && !quiet) useTreeStore.getState().setError(toFriendlyError(error).message);
      }
    };

    void load();
    const unsubscribe = treeService.subscribe({
      onInsert: (o) => useTreeStore.getState().addOrnament(o),
      onDelete: (id) => useTreeStore.getState().removeOrnament(id),
      onSettings: (s) => {
        const prev = useTreeStore.getState().settings;
        useTreeStore.getState().setSettings(s);
        // A new season began: reload everything.
        if (prev && prev.current_season_id !== s.current_season_id) void load(true);
      },
      onSeason: (s) => useTreeStore.getState().setSeason(s),
      onStatus: (status) => {
        useTreeStore.getState().setRealtime(status);
        // Anything hung before the live connection opened, or while it was
        // down, was never announced. Catch up every time it comes (back) up.
        if (status === 'live') void load(true);
      },
    });

    // Phones suspend sockets in the background; catch up when we return.
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load(true);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      unsubscribe();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
}
