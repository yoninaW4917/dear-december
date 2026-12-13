/**
 * The site's own services and the official Supabase client, talking over HTTP
 * and WebSocket to the real migrations and the real edge function (see
 * helpers/localSupabase.ts for what is real and what is imitated).
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { findServiceKey } from '../supabase/functions/_shared/serviceKey';
import { createSupabaseOwnerService, createSupabaseTreeService } from '../src/services/supabaseServices';
import type { PublicOrnament, SubmitPayload, TreeSettings } from '../src/types';
import { loadEdgeFunction } from './helpers/edgeFunction';
import { PUBLISHABLE_KEY, SECRET_KEY, startLocalSupabase, type LocalSupabase } from './helpers/localSupabase';

const OWNER = { email: 'owner@example.com', password: 'correct horse battery' };
const STRANGER = { email: 'stranger@example.com', password: 'let me in please' };
const SITE = 'https://yoninawu.me';

let backend: LocalSupabase;
const edgeEnv: Record<string, string | undefined> = { ALLOWED_ORIGINS: SITE };
let nextIp = 1;

/** One browser: its own storage, its own address, the public key only. */
function browser({ ip = `10.0.0.${nextIp++}` } = {}) {
  const storage = new Map<string, string>();
  const client: SupabaseClient = createClient(backend.url, PUBLISHABLE_KEY, {
    auth: {
      flowType: 'pkce',
      persistSession: true,
      autoRefreshToken: false,
      storage: {
        getItem: (k) => storage.get(k) ?? null,
        setItem: (k, v) => void storage.set(k, v),
        removeItem: (k) => void storage.delete(k),
      },
    },
    global: { headers: { origin: SITE, 'cf-connecting-ip': ip } },
  });
  return { client, tree: createSupabaseTreeService(client), owner: createSupabaseOwnerService(client) };
}

const letter = (over: Partial<SubmitPayload> = {}): SubmitPayload => ({
  kind: 'glass-bauble',
  color: 'burgundy',
  finish: 'glass',
  message: 'A private letter about a very specific penguin.',
  name: 'Maya',
  signature: 'signed',
  slots: [10, 11, 12],
  composeMs: 30_000,
  website: '',
  ...over,
});

async function until(check: () => boolean, what: string) {
  for (let i = 0; i < 200; i++) {
    if (check()) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

/** Pretend Christmas has come (or not), by moving the season to an earlier year. */
const itIsChristmas = (yes: boolean) =>
  backend.sql(
    yes
      ? `update public.seasons set year = 2020, unlock_at = '2020-12-25 05:00+00' where year = 2026`
      : `update public.seasons set year = 2026, unlock_at = '2026-12-25 05:00+00' where year = 2020`,
  );

beforeAll(async () => {
  const edgeFunction = await loadEdgeFunction(edgeEnv);
  backend = await startLocalSupabase({ edgeFunction });
  edgeEnv.SUPABASE_URL = backend.url;
  edgeEnv.SUPABASE_SECRET_KEYS = JSON.stringify({ default: SECRET_KEY });
  await backend.addUser(OWNER.email, OWNER.password, true);
  await backend.addUser(STRANGER.email, STRANGER.password);
});
afterAll(() => backend?.close());

describe('a visitor', () => {
  it('finds a bare tree that opens on Christmas Day', async () => {
    const snapshot = await browser().tree.loadTree();
    expect(snapshot.ornaments).toEqual([]);
    expect(snapshot.season.year).toBe(2026);
    expect(new Date(snapshot.season.unlock_at).toISOString()).toBe('2026-12-25T05:00:00.000Z');
    expect(snapshot.settings).toMatchObject({ owner_name: 'Yonina', submissions_open: true });
  });

  it('hangs an ornament that is still there for everyone else, with its place and its look', async () => {
    const saved = await browser().tree.submit(letter({ kind: 'snow-globe', color: 'midnight', finish: 'glass', slots: [42] }));
    const { ornaments } = await browser().tree.loadTree();
    const found = ornaments.find((o) => o.id === saved.id);
    expect(found).toMatchObject({ slot: 42, kind: 'snow-globe', color: 'midnight', finish: 'glass', display_name: 'Maya' });
    expect(found).toEqual(saved);
    expect(Math.hypot(found!.pos_x!, found!.pos_z!)).toBeGreaterThan(0.2);
  });

  it('moves to the next free place when two people pick the same one', async () => {
    const [a, b] = await Promise.all([
      browser().tree.submit(letter({ message: 'First', slots: [60, 61] })),
      browser().tree.submit(letter({ message: 'Second', slots: [60, 61] })),
    ]);
    expect([a.slot, b.slot].sort()).toEqual([60, 61]);
  });

  it('gets a kind explanation when something is refused, and nothing is saved', async () => {
    const before = (await browser().tree.loadTree()).ornaments.length;
    const { tree } = browser();
    await expect(tree.submit(letter({ message: '   ' }))).rejects.toThrow(/letter|write/i);
    await expect(tree.submit(letter({ composeMs: 50 }))).rejects.toThrow(/very quick/);
    await expect(tree.submit(letter({ website: 'http://spam.example' }))).rejects.toThrow(/Could not hang/);
    await expect(tree.submit(letter({ color: 'neon' as never }))).rejects.toThrow();
    await expect(tree.submit(letter({ slots: [42] }))).rejects.toThrow(/Someone just hung/);
    expect((await browser().tree.loadTree()).ornaments).toHaveLength(before);
  });

  it('is slowed down after a handful of ornaments, and a double tap counts once', async () => {
    const { tree } = browser();
    await tree.submit(letter({ message: 'One', slots: [70] }));
    await expect(tree.submit(letter({ message: 'One', slots: [71] }))).rejects.toThrow(/already hanging/);
    for (let i = 2; i <= 8; i++) await tree.submit(letter({ message: `Number ${i}`, slots: [160 + i] }));
    await expect(tree.submit(letter({ message: 'Nine', slots: [74] }))).rejects.toThrow(/wait a little/);
  });

  it('is told when the tree can’t be reached, instead of being shown a sample', async () => {
    backend.setDown(true);
    try {
      await expect(browser().tree.loadTree()).rejects.toThrow(/Couldn’t load the tree/);
    } finally {
      backend.setDown(false);
    }
  });
});

describe('everyone sees the same tree, live', () => {
  it('announces new ornaments, removals and settings to other browsers', async () => {
    const watcher = browser();
    const seen: PublicOrnament[] = [];
    const gone: string[] = [];
    const settings: TreeSettings[] = [];
    let status = '';
    const stop = watcher.tree.subscribe({
      onInsert: (o) => seen.push(o),
      onDelete: (id) => gone.push(id),
      onSettings: (s) => settings.push(s),
      onSeason: () => {},
      onStatus: (s) => (status = s),
    });
    await until(() => status === 'live', 'the live connection');

    const saved = await browser().tree.submit(letter({ message: 'Live!', slots: [80] }));
    await until(() => seen.length === 1, 'the new ornament');
    expect(seen[0]).toMatchObject({ id: saved.id, slot: 80, pos_x: saved.pos_x });
    expect(JSON.stringify(seen[0])).not.toContain('Live!');

    const { owner } = browser();
    await owner.signInWithPassword(OWNER.email, OWNER.password);
    await owner.updateSettings({ ownerName: 'Yoni' });
    await until(() => settings.at(-1)?.owner_name === 'Yoni', 'the new name');
    expect(settings.at(-1)?.appearance).toMatchObject({ lights: 'warm' });
    await owner.updateSettings({ ownerName: 'Yonina' });
    await owner.removeOrnament(saved.id);
    await until(() => gone.includes(saved.id), 'the removal');

    // A phone losing signal: the connection comes back by itself.
    status = '';
    backend.dropConnections();
    await until(() => status === 'live', 'the reconnection');
    stop();
  });

  it('can stop and start again straight away (tree → dashboard → tree)', async () => {
    const { tree } = browser();
    const seen: string[] = [];
    const events = { onInsert: (o: PublicOrnament) => seen.push(o.id), onDelete() {}, onSettings() {}, onSeason() {} };
    let status = '';
    const first = tree.subscribe({ ...events, onStatus: (s) => (status = s) });
    await until(() => status === 'live', 'the first connection');
    first();
    status = '';
    const second = tree.subscribe({ ...events, onStatus: (s) => (status = s) });
    await until(() => status === 'live', 'the second connection');
    const saved = await browser().tree.submit(letter({ message: 'After coming back', slots: [81] }));
    await until(() => seen.includes(saved.id), 'an ornament on the second connection');
    second();
  });

  it('can leave before the connection has opened, and come back', async () => {
    const { tree } = browser();
    const events = { onInsert() {}, onDelete() {}, onSettings() {}, onSeason() {} };
    tree.subscribe(events)();
    let status = '';
    const stop = tree.subscribe({ ...events, onStatus: (s) => (status = s) });
    await until(() => status === 'live', 'the connection');
    stop();
  });
});

describe('private letters', () => {
  const SECRET = 'penguin';

  /** Every way in that a browser’s developer tools would offer. */
  async function snoop(client: SupabaseClient) {
    const attempts = {
      'read messages': client.from('messages').select('*'),
      'read submission_meta': client.from('submission_meta').select('*'),
      'read owners': client.from('owners').select('*'),
      'join letters to ornaments': client.from('ornaments').select('*, messages!messages_ornament_id_fkey(*)'),
      'owner_read_letters': client.rpc('owner_read_letters'),
      'owner_list_ornaments': client.rpc('owner_list_ornaments'),
      'owner_overview': client.rpc('owner_overview'),
      'owner_set_unlock': client.rpc('owner_set_unlock', { p_local_time: '2026-12-25T00:00', p_timezone: 'America/Toronto' }),
      'insert an ornament': client.from('ornaments').insert({ slot: 1 }),
      'change an ornament': client.from('ornaments').update({ display_name: 'hacked' }).neq('slot', -1),
      'delete ornaments': client.from('ornaments').delete().neq('slot', -1),
      'move the unlock': client.from('seasons').update({ unlock_at: '2020-01-01' }).neq('year', 0),
      'become the owner': client.from('owners').insert({ user_id: '22222222-2222-4222-8222-222222222222' }),
      'create_ornament': client.rpc('create_ornament', {
        p_kind: 'heart',
        p_color: 'rose',
        p_finish: 'glass',
        p_slots: [150],
        p_message: 'Straight to the database',
        p_sender_name: null,
        p_display_name: null,
        p_signature: 'anonymous',
        p_ip_hash: 'a'.repeat(64),
      }),
    };
    return Object.fromEntries(
      await Promise.all(Object.entries(attempts).map(async ([name, attempt]) => [name, (await attempt).error?.message ?? 'ALLOWED'] as const)),
    );
  }

  it('can’t be read, joined, listed or unlocked by a visitor', async () => {
    const results = await snoop(browser().client);
    for (const [attempt, outcome] of Object.entries(results)) expect(outcome, attempt).toMatch(/permission denied/);
  });

  it('can’t be read by someone who signed in but isn’t the owner', async () => {
    const { client, owner } = browser();
    await owner.signInWithPassword(STRANGER.email, STRANGER.password);
    expect(await owner.isOwner()).toBe(false);
    const results = await snoop(client);
    for (const [attempt, outcome] of Object.entries(results)) expect(outcome, attempt).toMatch(/permission denied|not_owner/);
  });

  it('stay sealed for the owner too, until Christmas', async () => {
    const { client, owner } = browser();
    await owner.signInWithPassword(OWNER.email, OWNER.password);
    expect(await owner.isOwner()).toBe(true);
    await expect(owner.readLetters()).rejects.toThrow(/sealed/);
    const list = await owner.listOrnaments();
    expect(list.unlocked).toBe(false);
    expect(list.ornaments.length).toBeGreaterThan(3);
    expect(list.ornaments.every((o) => o.message === null)).toBe(true);
    await expect(owner.setUnlock('2026-12-01T00:00', 'America/Toronto')).rejects.toThrow(/before midnight on December 25/);
    expect((await client.from('messages').select('*')).error?.message).toMatch(/permission denied/);
  });

  it('have not crossed the wire to any browser so far', () => {
    const everything = backend.traffic.join('\n');
    expect(everything).toContain('"slot":42');
    expect(everything).not.toContain(SECRET);
    expect(everything).not.toContain(SECRET_KEY);
  });

  it('open for the owner, and only the owner, on Christmas Day', async () => {
    await itIsChristmas(true);
    try {
      const { owner } = browser();
      await owner.signInWithPassword(OWNER.email, OWNER.password);
      const letters = await owner.readLetters();
      expect(letters.some((l) => l.body.includes(SECRET) && l.sender_name === 'Maya')).toBe(true);
      expect((await owner.overview()).unlocked).toBe(true);

      const results = await snoop(browser().client);
      for (const [attempt, outcome] of Object.entries(results)) expect(outcome, attempt).toMatch(/permission denied/);
      await expect(browser().tree.submit(letter({ message: 'Too late', slots: [90] }))).rejects.toThrow(/already been opened/);
    } finally {
      await itIsChristmas(false);
    }
  });
});

describe('the owner', () => {
  it('signs in by password or emailed link, and no one else can', async () => {
    const { owner, client } = browser();
    await expect(owner.signInWithPassword(OWNER.email, 'wrong')).rejects.toThrow(/don’t match/);
    await expect(owner.sendMagicLink('nobody@example.com')).rejects.toThrow(/No owner account/);
    expect((await client.auth.signUp({ email: 'new@example.com', password: 'password123' })).error?.message).toMatch(/not allowed/);

    await owner.sendMagicLink(OWNER.email);
    const link = new URL(backend.mailbox.at(-1)!.link);
    expect(`${link.origin}${link.pathname}${link.hash}`).toBe(`${SITE}/dear-december/#/owner`);
    expect((await client.auth.exchangeCodeForSession(link.searchParams.get('code')!)).error).toBeNull();
    expect(await owner.isOwner()).toBe(true);
    await owner.signOut();
    expect(await owner.getSession()).toBeNull();
  });

  it('can pause the tree and start a new year', async () => {
    const { owner } = browser();
    await owner.signInWithPassword(OWNER.email, OWNER.password);
    await owner.updateSettings({ submissionsOpen: false });
    await expect(browser().tree.submit(letter({ message: 'Closed?', slots: [91] }))).rejects.toThrow(/resting/);
    await owner.updateSettings({ submissionsOpen: true });

    await owner.startSeason(2027, '2027-12-25T00:00', 'America/Toronto', 'Christmas 2027');
    const fresh = await browser().tree.loadTree();
    expect(fresh.season.year).toBe(2027);
    expect(fresh.ornaments).toEqual([]);
    const past = (await owner.listSeasons()).find((s) => s.year === 2026);
    expect(past?.ornament_count).toBeGreaterThan(3);
    await expect(owner.readLetters(past!.id)).rejects.toThrow(/sealed/);
  });
});

describe('the submit-ornament function', () => {
  const post = (body: unknown, origin = SITE) =>
    fetch(`${backend.url}/functions/v1/submit-ornament`, { method: 'POST', headers: { origin, apikey: PUBLISHABLE_KEY, 'cf-connecting-ip': '10.9.9.9' }, body: JSON.stringify(body) });

  it('only serves the real site', async () => {
    const elsewhere = await post(letter(), 'https://evil.example');
    expect(elsewhere.status).toBe(403);
    expect(elsewhere.headers.get('access-control-allow-origin')).toBe(SITE);
  });

  it('answers the live check’s empty request without saving anything', async () => {
    const res = await post({});
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: 'too_quick' });
  });

  it('works with new and legacy server keys', () => {
    const env = (vars: Record<string, string>) => (name: string) => vars[name];
    expect(findServiceKey(env({ SUPABASE_SECRET_KEYS: '{"default":"sb_secret_a","other":"sb_secret_b"}', SUPABASE_SERVICE_ROLE_KEY: 'legacy' }))).toBe('sb_secret_a');
    expect(findServiceKey(env({ SUPABASE_SECRET_KEYS: '{"mine":"sb_secret_b"}' }))).toBe('sb_secret_b');
    expect(findServiceKey(env({ SUPABASE_SECRET_KEYS: 'not json', SUPABASE_SERVICE_ROLE_KEY: 'legacy' }))).toBe('legacy');
    expect(findServiceKey(env({}))).toBeNull();
  });
});
