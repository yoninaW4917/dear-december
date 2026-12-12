import { beforeAll, describe, expect, it } from 'vitest';
import { createTestDb, type TestDb } from './helpers/supabaseStub';

const OWNER = '11111111-1111-4111-8111-111111111111';
const STRANGER = '22222222-2222-4222-8222-222222222222';
const hash = (n: number) => n.toString(16).padStart(64, 'a');

const CREATE = `select * from public.create_ornament($1, $2, $3, $4::int[], $5, $6, $7, $8, $9, $10)`;

function submission(overrides: Partial<Record<string, unknown>> = {}) {
  const v = {
    kind: 'glass-bauble',
    color: 'burgundy',
    finish: 'glass',
    slots: [5],
    message: 'Merry Christmas! Thank you for this year.',
    sender: 'Maya',
    display: 'Maya',
    signature: 'signed',
    ip: hash(1),
    client: 'Safari · iOS',
    ...overrides,
  };
  return [v.kind, v.color, v.finish, v.slots, v.message, v.sender, v.display, v.signature, v.ip, v.client];
}

async function expectError(promise: Promise<unknown>, pattern: RegExp) {
  await expect(promise).rejects.toThrow(pattern);
}

describe('database security model', () => {
  let t: TestDb;

  beforeAll(async () => {
    t = await createTestDb();
    await t.admin(`insert into auth.users (id, email) values ($1, 'owner@example.com'), ($2, 'someone@example.com')`, [OWNER, STRANGER]);
    await t.admin(`insert into public.owners (user_id) values ($1)`, [OWNER]);
  });

  it('seeds the 2026 season to unlock at midnight Dec 25 in Toronto', async () => {
    const [row] = await t.admin<{ unlock: string; timezone: string }>(
      `select to_char(unlock_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI') as unlock, timezone from public.seasons where year = 2026`,
    );
    expect(row.unlock).toBe('2026-12-25T05:00');
    expect(row.timezone).toBe('America/Toronto');
  });

  describe('visitors (anon)', () => {
    it('cannot call create_ornament directly — only the edge function (service role) can', async () => {
      await expectError(t.as('anon', CREATE, submission()), /permission denied/);
      await expectError(t.as('authenticated', CREATE, submission(), STRANGER), /permission denied/);
    });

    it('cannot write tables directly', async () => {
      const season = (await t.admin<{ id: string }>(`select id from public.seasons limit 1`))[0].id;
      await expectError(
        t.as('anon', `insert into public.ornaments (season_id, slot, kind, color, finish) values ($1, 1, 'heart', 'rose', 'glass')`, [season]),
        /permission denied/,
      );
      await expectError(t.as('anon', `update public.tree_settings set submissions_open = false`), /permission denied/);
      await expectError(t.as('anon', `delete from public.ornaments`), /permission denied/);
    });
  });

  describe('atomic submissions', () => {
    it('creates the ornament, its private letter and metadata together', async () => {
      const [row] = await t.as<{ id: string; slot: number; display_name: string }>('service_role', CREATE, submission());
      expect(row.slot).toBe(5);
      expect(row.display_name).toBe('Maya');
      const [counts] = await t.admin<{ m: number; s: number }>(
        `select (select count(*)::int from public.messages where ornament_id = $1) as m,
                (select count(*)::int from public.submission_meta where ornament_id = $1) as s`,
        [row.id],
      );
      expect(counts).toEqual({ m: 1, s: 1 });
    });

    it('falls back to the next preferred slot when one is taken', async () => {
      const [row] = await t.as<{ slot: number }>('service_role', CREATE, submission({ slots: [5, 6, 7], ip: hash(2) }));
      expect(row.slot).toBe(6);
    });

    it('rejects when every preferred slot is taken', async () => {
      await expectError(t.as('service_role', CREATE, submission({ slots: [5, 6], ip: hash(3) })), /slot_taken/);
    });

    it('rolls back completely on invalid input (no partial rows)', async () => {
      const before = await t.admin<{ n: number }>(`select count(*)::int as n from public.ornaments`);
      await expectError(
        t.as('service_role', CREATE, submission({ slots: [40], signature: 'anonymous', ip: hash(4) })),
        /invalid_input/,
      );
      await expectError(t.as('service_role', CREATE, submission({ slots: [41], message: '   ', ip: hash(4) })), /invalid_input/);
      await expectError(t.as('service_role', CREATE, submission({ slots: [42], message: 'x'.repeat(1001), ip: hash(4) })), /invalid_input/);
      await expectError(t.as('service_role', CREATE, submission({ slots: [43], signature: 'secret', ip: hash(4) })), /invalid_input/);
      await expectError(t.as('service_role', CREATE, submission({ slots: [999], ip: hash(4) })), /slot_taken|check/);
      const after = await t.admin<{ n: number }>(`select count(*)::int as n from public.ornaments`);
      expect(after[0].n).toBe(before[0].n);
    });

    it('rate-limits a single visitor', async () => {
      const ip = hash(99);
      await t.as('service_role', CREATE, submission({ slots: [20], ip }));
      await t.as('service_role', CREATE, submission({ slots: [21], ip }));
      await t.as('service_role', CREATE, submission({ slots: [22], ip }));
      await expectError(t.as('service_role', CREATE, submission({ slots: [23], ip })), /rate_limited/);
    });

    it('stores secret names privately and keeps anonymous letters nameless', async () => {
      const [secret] = await t.as<{ id: string; display_name: string | null }>(
        'service_role',
        CREATE,
        submission({ slots: [30], signature: 'secret', display: null, sender: 'Theo', ip: hash(5) }),
      );
      expect(secret.display_name).toBeNull();
      const [anon] = await t.as<{ id: string; display_name: string | null }>(
        'service_role',
        CREATE,
        submission({ slots: [31], signature: 'anonymous', display: null, sender: null, ip: hash(6) }),
      );
      expect(anon.display_name).toBeNull();
    });
  });

  describe('what visitors can read', () => {
    it('get_tree returns public ornament metadata and never letters', async () => {
      const [{ get_tree: tree }] = await t.as<{ get_tree: Record<string, unknown> }>('anon', `select public.get_tree()`);
      const ornaments = tree.ornaments as Record<string, unknown>[];
      expect(ornaments.length).toBeGreaterThanOrEqual(6);
      const json = JSON.stringify(tree);
      expect(json).not.toContain('Merry Christmas! Thank you');
      expect(json).not.toContain('Theo');
      expect(Object.keys(ornaments[0]).sort()).toEqual(
        ['color', 'created_at', 'display_name', 'finish', 'id', 'kind', 'season_id', 'slot'].sort(),
      );
    });

    it('anon cannot read messages, metadata or owners at all', async () => {
      await expectError(t.as('anon', `select * from public.messages`), /permission denied/);
      await expectError(t.as('anon', `select * from public.submission_meta`), /permission denied/);
      await expectError(t.as('anon', `select * from public.owners`), /permission denied/);
    });

    it('signed-in strangers cannot read letters either', async () => {
      await expectError(t.as('authenticated', `select * from public.messages`, [], STRANGER), /permission denied/);
      await expectError(t.as('authenticated', `select public.owner_read_letters()`, [], STRANGER), /not_owner/);
      await expectError(t.as('authenticated', `select public.owner_list_ornaments()`, [], STRANGER), /not_owner/);
      await expectError(t.as('authenticated', `select public.owner_overview()`, [], STRANGER), /not_owner/);
      await expectError(
        t.as('authenticated', `select public.owner_update_settings(p_submissions_open => false)`, [], STRANGER),
        /not_owner/,
      );
      const [{ owner_whoami: who }] = await t.as<{ owner_whoami: { is_owner: boolean } }>(
        'authenticated',
        `select public.owner_whoami()`,
        [],
        STRANGER,
      );
      expect(who.is_owner).toBe(false);
    });

    it('anon cannot call owner functions', async () => {
      await expectError(t.as('anon', `select public.owner_read_letters()`), /permission denied/);
      await expectError(t.as('anon', `select public.owner_remove_ornament(gen_random_uuid())`), /permission denied/);
    });
  });

  describe('the owner and the unlock', () => {
    it('before the unlock: metadata only, letters sealed', async () => {
      const [{ owner_list_ornaments: list }] = await t.as<{
        owner_list_ornaments: { unlocked: boolean; ornaments: Record<string, unknown>[] };
      }>('authenticated', `select public.owner_list_ornaments()`, [], OWNER);
      expect(list.unlocked).toBe(false);
      expect(list.ornaments.every((o) => o.message === null)).toBe(true);
      const secret = list.ornaments.find((o) => o.signature === 'secret');
      expect(secret?.sender_name).toBeNull();
      expect(list.ornaments.find((o) => o.signature === 'signed')?.sender_name).toBe('Maya');
      await expectError(t.as('authenticated', `select public.owner_read_letters()`, [], OWNER), /letters_sealed/);
    });

    it('converts the configured wall-clock unlock time through the time zone', async () => {
      const [{ owner_set_unlock: season }] = await t.as<{ owner_set_unlock: { unlock_at: string } }>(
        'authenticated',
        `select public.owner_set_unlock('2026-12-24 18:30'::timestamp, 'Europe/London')`,
        [],
        OWNER,
      );
      expect(new Date(season.unlock_at).toISOString()).toBe('2026-12-24T18:30:00.000Z');
      await expectError(
        t.as('authenticated', `select public.owner_set_unlock('2026-12-25 00:00'::timestamp, 'Mars/Olympus')`, [], OWNER),
        /invalid_timezone/,
      );
    });

    it('after the unlock: the owner can read every letter, and new submissions close', async () => {
      await t.as('authenticated', `select public.owner_set_unlock('2020-12-25 00:00'::timestamp, 'America/Toronto')`, [], OWNER);
      const [{ owner_read_letters: letters }] = await t.as<{ owner_read_letters: Record<string, unknown>[] }>(
        'authenticated',
        `select public.owner_read_letters()`,
        [],
        OWNER,
      );
      expect(letters.length).toBeGreaterThanOrEqual(6);
      expect(letters.some((l) => l.body === 'Merry Christmas! Thank you for this year.')).toBe(true);
      expect(letters.find((l) => l.signature === 'secret')?.sender_name).toBe('Theo');
      await expectError(t.as('service_role', CREATE, submission({ slots: [60], ip: hash(7) })), /season_unlocked/);
      // Visitors still never see letter text, even after the unlock.
      const [{ get_tree: tree }] = await t.as<{ get_tree: unknown }>('anon', `select public.get_tree()`);
      expect(JSON.stringify(tree)).not.toContain('Merry Christmas! Thank you');
      await t.as('authenticated', `select public.owner_set_unlock('2026-12-25 00:00'::timestamp, 'America/Toronto')`, [], OWNER);
    });

    it('can close submissions and validates appearance', async () => {
      await t.as('authenticated', `select public.owner_update_settings(p_submissions_open => false)`, [], OWNER);
      await expectError(t.as('service_role', CREATE, submission({ slots: [61], ip: hash(8) })), /submissions_closed/);
      await t.as('authenticated', `select public.owner_update_settings(p_submissions_open => true)`, [], OWNER);
      await expectError(
        t.as('authenticated', `select public.owner_update_settings(p_appearance => '{"lights":"neon"}'::jsonb)`, [], OWNER),
        /invalid_appearance/,
      );
      await t.as(
        'authenticated',
        `select public.owner_update_settings(p_appearance => '{"lights":"vintage","topper":"north-star","garland":false,"snow":"flurry","scene":"day"}'::jsonb)`,
        [],
        OWNER,
      );
    });

    it('can remove an ornament, which deletes its letter too', async () => {
      const [victim] = await t.as<{ id: string }>('service_role', CREATE, submission({ slots: [70], ip: hash(9) }));
      const [{ owner_remove_ornament: removed }] = await t.as<{ owner_remove_ornament: boolean }>(
        'authenticated',
        `select public.owner_remove_ornament($1)`,
        [victim.id],
        OWNER,
      );
      expect(removed).toBe(true);
      const rows = await t.admin(`select 1 from public.messages where ornament_id = $1`, [victim.id]);
      expect(rows).toHaveLength(0);
    });

    it('archives a season: visitors see a fresh tree, the owner keeps the archive', async () => {
      const [{ owner_start_season: next }] = await t.as<{ owner_start_season: { id: string; year: number } }>(
        'authenticated',
        `select public.owner_start_season(2027, '2027-12-25 00:00'::timestamp, 'America/Toronto')`,
        [],
        OWNER,
      );
      expect(next.year).toBe(2027);
      const [{ get_tree: tree }] = await t.as<{ get_tree: { ornaments: unknown[]; season: { year: number } } }>(
        'anon',
        `select public.get_tree()`,
      );
      expect(tree.season.year).toBe(2027);
      expect(tree.ornaments).toHaveLength(0);
      const oldRows = await t.as('anon', `select * from public.ornaments`);
      expect(oldRows).toHaveLength(0);
      const oldSeasons = await t.as('anon', `select * from public.seasons`);
      expect(oldSeasons).toHaveLength(1);

      const [{ owner_list_seasons: seasons }] = await t.as<{ owner_list_seasons: { year: number; ornament_count: number; archived_at: string | null }[] }>(
        'authenticated',
        `select public.owner_list_seasons()`,
        [],
        OWNER,
      );
      expect(seasons.map((s) => s.year)).toEqual([2027, 2026]);
      expect(seasons[1].ornament_count).toBeGreaterThan(0);
      expect(seasons[1].archived_at).not.toBeNull();
      await expectError(
        t.as('authenticated', `select public.owner_start_season(2027, '2027-12-25 00:00'::timestamp, 'America/Toronto')`, [], OWNER),
        /season_exists/,
      );
    });
  });
});
