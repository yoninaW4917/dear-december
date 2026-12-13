import { create } from 'zustand';
import type { RealtimeStatus } from '../services/types';
import type { PublicOrnament, Season, TreeSettings, TreeSnapshot } from '../types';

interface TreeState {
  status: 'loading' | 'ready' | 'error';
  error: string | null;
  settings: TreeSettings | null;
  season: Season | null;
  ornaments: PublicOrnament[];
  /** server clock minus local clock, so countdowns don't trust a wrong device clock. */
  serverOffsetMs: number;
  realtime: RealtimeStatus;
  /** Most recent arrival (any source) — drives the "lights sparkle" moment. */
  lastArrival: { id: string; at: number } | null;
  setLoading(): void;
  setError(message: string): void;
  setSnapshot(snapshot: TreeSnapshot): void;
  addOrnament(ornament: PublicOrnament): void;
  removeOrnament(id: string): void;
  setSettings(settings: TreeSettings): void;
  setSeason(season: Season): void;
  setRealtime(status: RealtimeStatus): void;
}

export const useTreeStore = create<TreeState>((set, get) => ({
  status: 'loading',
  error: null,
  settings: null,
  season: null,
  ornaments: [],
  serverOffsetMs: 0,
  realtime: 'connecting',
  lastArrival: null,

  setLoading: () => set({ status: 'loading', error: null }),
  setError: (message) => set({ status: 'error', error: message }),

  setSnapshot: (snapshot) => {
    // An ornament can arrive (yours, or over realtime) while a refresh is in
    // flight. If it is newer than the refresh (or was saved alongside it), keep it.
    const since = Date.parse(snapshot.server_time) - 5000;
    const known = new Set(snapshot.ornaments.map((o) => o.id));
    const taken = new Set(snapshot.ornaments.map((o) => o.slot));
    const newer = get().ornaments.filter(
      (o) => !known.has(o.id) && !taken.has(o.slot) && o.season_id === snapshot.season.id && Date.parse(o.created_at) > since,
    );
    set({
      status: 'ready',
      error: null,
      settings: snapshot.settings,
      season: snapshot.season,
      ornaments: [...snapshot.ornaments, ...newer],
      serverOffsetMs: new Date(snapshot.server_time).getTime() - Date.now(),
    });
  },

  addOrnament: (ornament) => {
    const { ornaments, season } = get();
    if (season && ornament.season_id !== season.id) return;
    if (ornaments.some((o) => o.id === ornament.id)) return;
    // A slot holds one ornament: a realtime echo for the same slot replaces an optimistic copy.
    const filtered = ornaments.filter((o) => o.slot !== ornament.slot);
    set({ ornaments: [...filtered, ornament], lastArrival: { id: ornament.id, at: performance.now() } });
  },

  removeOrnament: (id) => set({ ornaments: get().ornaments.filter((o) => o.id !== id) }),
  setSettings: (settings) => set({ settings }),
  setSeason: (season) => {
    const current = get().season;
    if (!current || current.id === season.id) set({ season });
  },
  setRealtime: (realtime) => set({ realtime }),
}));

export const now = () => new Date(Date.now() + useTreeStore.getState().serverOffsetMs);
