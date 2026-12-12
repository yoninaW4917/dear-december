import { create } from 'zustand';

/** Small UI preferences (not data) remembered on this device. */
export type QualityPreference = 'auto' | 'lite';

interface Preferences {
  sound: boolean;
  music: boolean;
  quality: QualityPreference;
  setSound(on: boolean): void;
  setMusic(on: boolean): void;
  setQuality(q: QualityPreference): void;
}

const KEY = 'dear-december:prefs';

function load(): Partial<Pick<Preferences, 'sound' | 'quality'>> {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>;
    return {
      sound: typeof parsed.sound === 'boolean' ? parsed.sound : undefined,
      quality: parsed.quality === 'lite' ? 'lite' : undefined,
    };
  } catch {
    return {};
  }
}

function save(p: Pick<Preferences, 'sound' | 'quality'>) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* private mode — fine */
  }
}

const initial = load();

export const usePreferences = create<Preferences>((set, get) => ({
  sound: initial.sound ?? true,
  // Music always starts off; it's opt-in every visit.
  music: false,
  quality: initial.quality ?? 'auto',
  setSound: (sound) => {
    set({ sound });
    save({ sound, quality: get().quality });
  },
  setMusic: (music) => set({ music }),
  setQuality: (quality) => {
    set({ quality });
    save({ sound: get().sound, quality });
  },
}));
