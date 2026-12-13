/**
 * Builds supabase/setup.sql: every migration, in order, as one script that can
 * be pasted into the Supabase SQL Editor. Run `npm run db:bundle` after adding
 * a migration (a test fails if the bundle is out of date).
 *
 *   node scripts/build-sql.mjs            write supabase/setup.sql
 *   node scripts/build-sql.mjs --slots    print the tree_slots rows for a migration
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const MIGRATIONS = join('supabase', 'migrations');

const HEADER = `-- ════════════════════════════════════════════════════════════════════════════
-- Dear December — complete database setup
--
-- GENERATED from supabase/migrations by \`npm run db:bundle\`. Don't edit by hand.
--
-- Run this ONCE: Supabase dashboard → SQL Editor → New query → paste everything
-- → Run. It either finishes completely or changes nothing at all.
-- ════════════════════════════════════════════════════════════════════════════
begin;

do $guard$
begin
  if to_regclass('public.tree_settings') is not null then
    raise exception 'Dear December is already installed in this project, so nothing was changed.';
  end if;
end
$guard$;
`;

const FOOTER = `
commit;

-- Let the Data API notice the new functions straight away.
notify pgrst, 'reload schema';

-- What you should see: one row saying the tree is ready, with 0 ornaments.
select 'Dear December is ready' as status,
       (select count(*) from public.ornaments) as ornaments,
       to_char(s.unlock_at at time zone s.timezone, 'FMMonth DD, YYYY HH24:MI') || ' (' || s.timezone || ')' as letters_open
from public.seasons s where s.id = public.current_season_id();
`;

export function buildSetupSql(dir = MIGRATIONS) {
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  const body = files.map((f) => `\n-- ▸▸▸ ${f}\n\n${readFileSync(join(dir, f), 'utf8').replaceAll('\r\n', '\n').trim()}\n`);
  return HEADER + body.join('') + FOOTER;
}

async function printSlots() {
  const { runnerImport } = await import('vite');
  const { module } = await runnerImport(join(process.cwd(), 'src', 'tree', 'shape.ts'));
  const rows = module.getSlots().map((s) => `(${s.id}, ${s.x.toFixed(4)}, ${s.y.toFixed(4)}, ${s.z.toFixed(4)})`);
  const lines = [];
  for (let i = 0; i < rows.length; i += 4) lines.push(`  ${rows.slice(i, i + 4).join(', ')}`);
  console.log(`${lines.join(',\n')};`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  if (process.argv.includes('--slots')) await printSlots();
  else {
    writeFileSync(join('supabase', 'setup.sql'), buildSetupSql());
    console.log('Wrote supabase/setup.sql');
  }
}
