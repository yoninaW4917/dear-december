import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { defaultUnlockFor } from '../src/config/season';
import { getSlots } from '../src/tree/shape';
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

    it('rate-limits one address, with room for friends who share it', async () => {
      const ip = hash(99);
      for (let i = 0; i < 8; i++) {
        await t.as('service_role', CREATE, submission({ slots: [160 + i], message: `Letter ${i}`, ip }));
      }
      await expectError(t.as('service_role', CREATE, submission({ slots: [23], message: 'One too many', ip })), /rate_limited/);
    });

    it('treats the same letter sent twice as one', async () => {
      const ip = hash(98);
      const letter = submission({ slots: [24, 25], message: 'Only once, please.', ip });
      await t.as('service_role', CREATE, letter);
      await expectError(t.as('service_role', CREATE, letter), /duplicate_letter/);
      const [{ n }] = await t.admin<{ n: number }>(`select count(*)::int as n from public.messages where body = 'Only once, please.'`);
      expect(n).toBe(1);
    });

    it('slows down a flood that comes from many addresses', async () => {
      const flooded = t.db.transaction(async (tx) => {
        for (let i = 0; i < 31; i++) {
          await tx.query(CREATE, submission({ slots: [100 + i], message: `Flood ${i}`, ip: hash(1000 + i) }));
        }
      });
      await expectError(flooded, /busy/);
    });

    it('stores where the ornament hangs, from the server’s own list of places', async () => {
      const [row] = await t.admin<{ slot: number; pos_x: number; pos_y: number; pos_z: number }>(
        `select slot, pos_x, pos_y, pos_z from public.ornaments where slot = 5`,
      );
      const spot = getSlots()[5];
      expect(row.pos_x).toBeCloseTo(spot.x, 3);
      expect(row.pos_y).toBeCloseTo(spot.y, 3);
      expect(row.pos_z).toBeCloseTo(spot.z, 3);
    });

    it('never keeps an ornament without its letter, whoever writes the row', async () => {
      const [{ id: season }] = await t.admin<{ id: string }>(`select id from public.seasons where year = 2026`);
      await expectError(
        t.admin(`insert into public.ornaments (season_id, slot, kind, color, finish) values ($1, 150, 'heart', 'rose', 'glass')`, [season]),
        /ornaments_have_a_letter/,
      );
      await expectError(t.admin(`delete from public.messages where body = 'Only once, please.'`), /ornaments_have_a_letter/);
      const [{ n }] = await t.admin<{ n: number }>(
        `select count(*)::int as n from public.ornaments o where not exists (select 1 from public.messages m where m.ornament_id = o.id)`,
      );
      expect(n).toBe(0);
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
        ['color', 'created_at', 'display_name', 'finish', 'id', 'kind', 'pos_x', 'pos_y', 'pos_z', 'season_id', 'slot'].sort(),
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
        `select public.owner_set_unlock('2026-12-25 18:30'::timestamp, 'Europe/London')`,
        [],
        OWNER,
      );
      expect(new Date(season.unlock_at).toISOString()).toBe('2026-12-25T18:30:00.000Z');
      await expectError(
        t.as('authenticated', `select public.owner_set_unlock('2026-12-25 00:00'::timestamp, 'Mars/Olympus')`, [], OWNER),
        /invalid_timezone/,
      );
    });

    it('refuses to open letters before midnight on December 25 in Toronto, even for the owner', async () => {
      const setUnlock = (local: string, tz: string) =>
        t.as<{ owner_set_unlock: { unlock_at: string } }>('authenticated', `select public.owner_set_unlock($1::timestamp, $2)`, [local, tz], OWNER);
      await expectError(setUnlock('2026-12-24 23:59', 'America/Toronto'), /unlock_too_early/);
      await expectError(setUnlock('2020-01-01 00:00', 'America/Toronto'), /unlock_too_early/);
      // Midnight in Tokyo is still December 24 in Toronto.
      await expectError(setUnlock('2026-12-25 00:00', 'Asia/Tokyo'), /unlock_too_early/);
      // Not even a direct table edit gets around it.
      await expectError(t.admin(`update public.seasons set unlock_at = now()`), /seasons_unlock_not_before_christmas/);
      // Later is fine, and so is coming back to midnight.
      await setUnlock('2026-12-26 09:00', 'America/Toronto');
      const [{ owner_set_unlock: back }] = await setUnlock('2026-12-25 00:00', 'America/Toronto');
      expect(new Date(back.unlock_at).toISOString()).toBe('2026-12-25T05:00:00.000Z');
      await expectError(t.as('authenticated', `select public.owner_read_letters()`, [], OWNER), /letters_sealed/);
    });

    it('opens at the exact moment, not a second before', async () => {
      // Move the season so that "now" is just before, then just after, its unlock.
      // (The floor is lifted for this one check, inside a transaction that rolls back.)
      const readAt = (offset: string) =>
        t.db.transaction(async (tx) => {
          await tx.exec(`alter table public.seasons drop constraint seasons_unlock_not_before_christmas`);
          await tx.exec(`update public.seasons set unlock_at = now() + interval '${offset}' where year = 2026`);
          await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: OWNER, role: 'authenticated' })]);
          await tx.exec(`set local role authenticated`);
          let outcome: string;
          try {
            await tx.query(`select public.owner_read_letters()`);
            outcome = 'open';
          } catch (e) {
            outcome = (e as Error).message;
          }
          await tx.rollback();
          return outcome;
        });
      expect(await readAt('1 second')).toMatch(/letters_sealed/);
      expect(await readAt('0 seconds')).toBe('open');
    });

    it('after the unlock: the owner can read every letter, and new submissions close', async () => {
      // Stand in for Christmas morning: pretend this is an earlier year's season.
      await t.admin(`update public.seasons set year = 2020, unlock_at = '2020-12-25 05:00+00' where year = 2026`);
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
      await t.admin(`update public.seasons set year = 2026, unlock_at = '2026-12-25 05:00+00' where year = 2020`);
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

describe('installing the database', () => {
  it('starts with a bare tree: no ornaments, no letters, no owner', async () => {
    const t = await createTestDb();
    const [row] = await t.admin(
      `select (select count(*)::int from public.ornaments) as ornaments,
              (select count(*)::int from public.messages) as messages,
              (select count(*)::int from public.owners) as owners`,
    );
    expect(row).toEqual({ ornaments: 0, messages: 0, owners: 0 });
  });

  it('supabase/setup.sql is the migrations, up to date', async () => {
    const { buildSetupSql } = await import('../scripts/build-sql.mjs');
    expect(readFileSync('supabase/setup.sql', 'utf8').replaceAll('\r\n', '\n'), 'run `npm run db:bundle`').toBe(buildSetupSql());
  });

  it('supabase/setup.sql works when pasted, and a second run changes nothing', async () => {
    const t = await createTestDb({ fromSetupScript: true });
    await t.as('service_role', CREATE, submission());
    await expectError(t.db.exec(readFileSync('supabase/setup.sql', 'utf8')), /already installed/);
    await t.db.exec('rollback');
    const [{ get_tree: tree }] = await t.as<{ get_tree: { ornaments: unknown[] } }>('anon', `select public.get_tree()`);
    expect(tree.ornaments).toHaveLength(1);
  });

  it('supabase/make-owner.sql names the owner by email, and explains a wrong one', async () => {
    const t = await createTestDb();
    await t.admin(`insert into auth.users (id, email) values ($1, 'yonina@example.com')`, [OWNER]);
    const sql = readFileSync('supabase/make-owner.sql', 'utf8');
    await expectError(t.db.exec(sql), /There is no account for "YOUR-EMAIL-HERE"/);
    const results = await t.db.exec(sql.replace('YOUR-EMAIL-HERE', ' Yonina@Example.com '));
    expect(results.at(-1)?.rows).toEqual([{ tree_owner: 'yonina@example.com' }]);
  });

  it('knows the same places to hang an ornament as the 3D tree', async () => {
    const t = await createTestDb();
    const rows = await t.admin<{ id: number; x: number; y: number; z: number }>(`select id, x, y, z from public.tree_slots order by id`);
    const slots = getSlots();
    expect(rows).toHaveLength(slots.length);
    for (const row of rows) {
      const s = slots[row.id];
      expect(Math.hypot(row.x - s.x, row.y - s.y, row.z - s.z)).toBeLessThan(0.001);
    }
  });

  it('agrees with the site about when Christmas starts', async () => {
    const t = await createTestDb();
    for (const year of [2026, 2027, 2030]) {
      const [{ at }] = await t.admin<{ at: Date }>(`select public.earliest_unlock($1) as at`, [year]);
      expect(at.toISOString()).toBe(defaultUnlockFor(year).toISOString());
    }
  });

  // Whatever the project's "automatically expose new tables" setting is, the
  // permissions must come out the same.
  it.each([
    ['off', false],
    ['on', true],
  ])('grants exactly what visitors need (automatic table access %s)', async (_label, autoExpose) => {
    const t = await createTestDb({ autoExpose });
    const tables = await t.admin<{ grant: string }>(
      `select r.rolname || ' ' || lower(p.priv) || ' ' || c.relname as grant
         from pg_class c
         cross join pg_roles r
         cross join (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')) p(priv)
        where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
          and r.rolname in ('anon', 'authenticated', 'service_role')
          and has_table_privilege(r.oid, c.oid, p.priv)
        order by 1`,
    );
    expect(tables.map((g) => g.grant)).toEqual([
      'anon select ornaments',
      'anon select seasons',
      'anon select tree_settings',
      'authenticated select ornaments',
      'authenticated select seasons',
      'authenticated select tree_settings',
    ]);

    const functions = await t.admin<{ role: string; names: string[] }>(
      `select r.rolname as role, array_agg(p.proname::text order by p.proname) as names
         from pg_proc p cross join pg_roles r
        where p.pronamespace = 'public'::regnamespace
          and r.rolname in ('anon', 'authenticated', 'service_role')
          and has_function_privilege(r.oid, p.oid, 'EXECUTE')
        group by r.rolname`,
    );
    const callable = Object.fromEntries(functions.map((f) => [f.role, f.names]));
    expect(callable.anon).toEqual(['current_season_id', 'get_tree', 'is_owner']);
    expect(callable.authenticated).toEqual([
      'current_season_id',
      'get_tree',
      'is_owner',
      'owner_list_ornaments',
      'owner_list_seasons',
      'owner_overview',
      'owner_read_letters',
      'owner_remove_ornament',
      'owner_set_unlock',
      'owner_start_season',
      'owner_update_settings',
      'owner_whoami',
    ]);
    expect(callable.service_role).toContain('create_ornament');

    const withoutRls = await t.admin(
      `select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`,
    );
    expect(withoutRls).toEqual([]);
  });
});
