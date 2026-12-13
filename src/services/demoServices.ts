/**
 * Demo mode — development only (or a build made with VITE_DEMO=true).
 * Everything lives in this tab's memory and disappears on reload. The UI says
 * so clearly; nothing here pretends to be persistent.
 */
import { ORNAMENTS, ORNAMENT_KINDS, SLOT_COUNT } from '../../supabase/functions/_shared/catalog';
import { validateSubmission } from '../../supabase/functions/_shared/validation';
import { currentSeasonYear, defaultUnlockFor, DEFAULT_UNLOCK } from '../config/season';
import { createRng } from '../lib/rng';
import { isValidTimeZone, parseLocalInputValue, zonedTimeToUtc } from '../lib/time';
import {
  DEFAULT_APPEARANCE,
  type Letter,
  type OwnerOrnament,
  type OwnerSeason,
  type PublicOrnament,
  type Season,
  type TreeSettings,
} from '../types';
import { FriendlyError } from './errors';
import type { OwnerService, OwnerSession, TreeEvents, TreeService } from './types';

const SAMPLE_LETTERS: { name: string | null; signature: 'signed' | 'secret' | 'anonymous'; body: string }[] = [
  { name: 'Maya', signature: 'signed', body: 'Merry Christmas! This year was so much better because you were in it. Thank you for every late-night call and every “I’m outside”.\n\nHere’s to more snowy walks and terrible movies.' },
  { name: 'Grandma June', signature: 'signed', body: 'My darling, I hope this little ornament reminds you of the tree in our old front window. Wear a warm scarf. Call your grandmother. I love you more than all the stars.' },
  { name: 'Theo', signature: 'secret', body: 'Guess who! I still owe you a hot chocolate from February. Consider this a written IOU, legally binding until Christmas Eve.' },
  { name: null, signature: 'anonymous', body: 'You probably don’t know how much your kindness meant to me this year. You made a hard semester feel survivable. Merry Christmas.' },
  { name: 'Priya', signature: 'signed', body: 'To the person who always remembers everyone’s birthdays: this one’s for you. May your December be slow and soft and full of good bread.' },
  { name: 'Sam & Lou', signature: 'signed', body: 'From both of us (and the cat, who refused to sign). Thank you for feeding him in July. He has not forgiven us for leaving. Merry Christmas!' },
  { name: 'Noor', signature: 'secret', body: 'I picked the snow globe because you once told me winter is your favourite kind of quiet. I hope you get lots of it.' },
  { name: 'Eli', signature: 'signed', body: 'Ho ho ho. I am contractually obligated to say that. Have a wonderful holiday and please send me your cookie recipe.' },
  { name: null, signature: 'anonymous', body: 'Secret admirer of your playlists. Merry Christmas!' },
  { name: 'Hana', signature: 'signed', body: 'One year since we met at that terrible party. Best terrible party ever. Love you, friend.' },
  { name: 'Jules', signature: 'signed', body: 'For the brightest ornament on any tree. Don’t let anyone tell you otherwise.' },
  { name: 'Rosa', signature: 'secret', body: 'You make every room warmer, like a candle in a window. Thank you for this year.' },
];

const DEMO_SEASON_ID = 'demo-season';

function buildDemoState() {
  const year = currentSeasonYear();
  const season: Season = {
    id: DEMO_SEASON_ID,
    year,
    title: `Christmas ${year}`,
    unlock_at: defaultUnlockFor(year).toISOString(),
    timezone: DEFAULT_UNLOCK.timeZone,
  };
  const settings: TreeSettings = {
    owner_name: 'Yonina',
    submissions_open: true,
    appearance: { ...DEFAULT_APPEARANCE },
    current_season_id: DEMO_SEASON_ID,
  };

  const rng = createRng(1225);
  const slots = Array.from({ length: SLOT_COUNT }, (_, i) => i);
  for (let i = slots.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }

  const count = 38;
  const start = Date.now() - 1000 * 60 * 60 * 24 * 9;
  const records: OwnerOrnament[] = [];
  for (let i = 0; i < count; i++) {
    const kind = ORNAMENT_KINDS[i % ORNAMENT_KINDS.length];
    const spec = ORNAMENTS[kind];
    const letter = SAMPLE_LETTERS[i % SAMPLE_LETTERS.length];
    records.push({
      id: `demo-${i}`,
      season_id: DEMO_SEASON_ID,
      slot: slots[i],
      kind,
      color: spec.colors[Math.floor(rng.next() * spec.colors.length)],
      finish: spec.finishes[Math.floor(rng.next() * spec.finishes.length)],
      display_name: letter.signature === 'signed' ? letter.name : null,
      created_at: new Date(start + i * 1000 * 60 * 60 * 5.3).toISOString(),
      signature: letter.signature,
      sender_name: letter.name,
      message_length: letter.body.length,
      message: letter.body,
      client_summary: rng.pick(['Safari · iOS', 'Instagram · iOS', 'Chrome · Android', 'Chrome · macOS', 'Firefox · Windows']),
    });
  }
  const archive: { season: Season; created_at: string; archived_at: string; records: OwnerOrnament[] }[] = [];
  return { season, settings, records, archive, seasonCreated: new Date(start).toISOString() };
}

function demoUnlock(localTime: string, timeZone: string): Date {
  const wall = parseLocalInputValue(localTime);
  if (!wall) throw new FriendlyError('Pick a date and time for the letters to open.');
  if (!isValidTimeZone(timeZone)) throw new FriendlyError('That time zone isn’t recognised.');
  return zonedTimeToUtc(wall, timeZone);
}

// Marked pure so production builds, which never use it, drop this whole file.
const state = /* @__PURE__ */ buildDemoState();
const listeners = new Set<TreeEvents>();

const toPublic = (o: OwnerOrnament): PublicOrnament => ({
  id: o.id,
  season_id: o.season_id,
  slot: o.slot,
  kind: o.kind,
  color: o.color,
  finish: o.finish,
  display_name: o.display_name,
  created_at: o.created_at,
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const isUnlocked = () => Date.now() >= new Date(state.season.unlock_at).getTime();

function seasonData(seasonId?: string) {
  if (!seasonId || seasonId === state.season.id) return { season: state.season, records: state.records };
  const past = state.archive.find((a) => a.season.id === seasonId);
  if (!past) throw new FriendlyError('That season doesn’t exist.');
  return past;
}

export const demoTreeService: TreeService = {
  mode: 'demo',

  async loadTree() {
    await wait(250);
    return {
      settings: { ...state.settings, appearance: { ...state.settings.appearance } },
      season: { ...state.season },
      ornaments: state.records.map(toPublic),
      server_time: new Date().toISOString(),
    };
  },

  subscribe(events) {
    listeners.add(events);
    events.onStatus?.('live');
    return () => listeners.delete(events);
  },

  async submit(payload) {
    await wait(900);
    if (!state.settings.submissions_open) throw new FriendlyError('The tree is resting right now — new ornaments are closed.');
    if (isUnlocked()) throw new FriendlyError('It’s Christmas! This year’s letters have already been opened.');
    const result = validateSubmission(payload);
    if (!result.ok) throw new FriendlyError(result.error);
    const taken = new Set(state.records.map((r) => r.slot));
    const slot = result.value.slots.find((s) => !taken.has(s));
    if (slot === undefined) throw new FriendlyError('Someone just hung an ornament in that spot. Choose another?');
    const v = result.value;
    const record: OwnerOrnament = {
      id: `demo-${crypto.randomUUID()}`,
      season_id: state.season.id,
      slot,
      kind: v.kind,
      color: v.color,
      finish: v.finish,
      display_name: v.displayName,
      created_at: new Date().toISOString(),
      signature: v.signature,
      sender_name: v.senderName,
      message_length: v.message.length,
      message: v.message,
      client_summary: 'This browser (demo)',
    };
    state.records.push(record);
    const pub = toPublic(record);
    // The submitting tab adds it itself; other demo listeners hear about it here.
    return pub;
  },
};

let demoSession: OwnerSession | null = null;
const authListeners = new Set<(s: OwnerSession | null) => void>();
const emitAuth = () => authListeners.forEach((cb) => cb(demoSession));

export const demoOwnerService: OwnerService = {
  mode: 'demo',

  async getSession() {
    return demoSession;
  },
  onAuthChange(callback) {
    authListeners.add(callback);
    return () => authListeners.delete(callback);
  },
  async signInWithPassword() {
    demoSession = { userId: 'demo-owner', email: 'owner@demo.local' };
    emitAuth();
  },
  async sendMagicLink() {
    throw new FriendlyError('Magic links need a real Supabase project. Use “Enter demo dashboard” instead.');
  },
  async signOut() {
    demoSession = null;
    emitAuth();
  },
  async isOwner() {
    return demoSession !== null;
  },

  async overview() {
    await wait(150);
    const total = state.records.length;
    const dayAgo = Date.now() - 86400000;
    return {
      settings: { ...state.settings },
      season: { ...state.season, archived_at: null },
      unlocked: isUnlocked(),
      server_time: new Date().toISOString(),
      total,
      last_24h: state.records.filter((r) => new Date(r.created_at).getTime() > dayAgo).length,
      signed: state.records.filter((r) => r.signature === 'signed').length,
      anonymous: state.records.filter((r) => r.signature === 'anonymous').length,
    };
  },

  async listOrnaments(seasonId) {
    await wait(150);
    const { season, records } = seasonData(seasonId);
    // Mirror the server: message text only after the unlock moment.
    const unlocked = Date.now() >= new Date(season.unlock_at).getTime();
    return {
      season: { ...season },
      unlocked,
      ornaments: [...records].reverse().map((r) => ({
        ...r,
        message: unlocked ? r.message : null,
        sender_name: unlocked || r.signature === 'signed' ? r.sender_name : null,
      })),
    };
  },

  /** Sample letters only, so the reveal can be previewed in the demo dashboard. */
  async readLetters(seasonId) {
    await wait(200);
    return seasonData(seasonId).records.map<Letter>((r) => ({
      ornament_id: r.id,
      slot: r.slot,
      kind: r.kind,
      color: r.color,
      finish: r.finish,
      created_at: r.created_at,
      sender_name: r.sender_name,
      signature: r.signature,
      body: r.message ?? '',
    }));
  },

  async removeOrnament(id) {
    const index = state.records.findIndex((r) => r.id === id);
    if (index < 0) throw new FriendlyError('That ornament was already removed.');
    state.records.splice(index, 1);
    listeners.forEach((l) => l.onDelete(id));
  },

  async updateSettings(patch) {
    if (patch.ownerName) state.settings.owner_name = patch.ownerName;
    if (patch.submissionsOpen !== undefined) state.settings.submissions_open = patch.submissionsOpen;
    if (patch.appearance) state.settings.appearance = { ...patch.appearance };
    listeners.forEach((l) => l.onSettings({ ...state.settings }));
  },

  async setUnlock(localTime, timeZone, seasonId, title) {
    const at = demoUnlock(localTime, timeZone);
    const target = seasonData(seasonId).season;
    target.unlock_at = at.toISOString();
    target.timezone = timeZone;
    if (title?.trim()) target.title = title.trim().slice(0, 80);
    if (target === state.season) listeners.forEach((l) => l.onSeason({ ...state.season }));
  },

  async startSeason(year, localUnlock, timeZone, title) {
    if (!Number.isInteger(year) || year < 2000 || year > 2200) throw new FriendlyError('Choose a year between 2000 and 2200.');
    if (year === state.season.year || state.archive.some((a) => a.season.year === year)) {
      throw new FriendlyError(`There is already a season for ${year}.`);
    }
    const at = demoUnlock(localUnlock, timeZone);
    state.archive.unshift({
      season: state.season,
      created_at: state.seasonCreated,
      archived_at: new Date().toISOString(),
      records: state.records,
    });
    state.season = {
      id: `demo-season-${year}`,
      year,
      title: title?.trim() ? title.trim().slice(0, 80) : `Christmas ${year}`,
      unlock_at: at.toISOString(),
      timezone: timeZone,
    };
    state.seasonCreated = new Date().toISOString();
    state.records = [];
    state.settings.current_season_id = state.season.id;
    listeners.forEach((l) => l.onSeason({ ...state.season }));
  },

  async listSeasons() {
    const current: OwnerSeason = {
      ...state.season,
      archived_at: null,
      created_at: state.seasonCreated,
      is_current: true,
      unlocked: isUnlocked(),
      ornament_count: state.records.length,
    };
    const past = state.archive.map<OwnerSeason>((a) => ({
      ...a.season,
      archived_at: a.archived_at,
      created_at: a.created_at,
      is_current: false,
      unlocked: Date.now() >= new Date(a.season.unlock_at).getTime(),
      ornament_count: a.records.length,
    }));
    return [current, ...past];
  },
};
