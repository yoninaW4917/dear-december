/**
 * Drives the real production build in a real browser against the local
 * Supabase stand-in (tests/helpers/localSupabase.ts): two visitors on a
 * computer and a phone, the owner, and Christmas morning.
 *
 *   npm run test:e2e            needs Chrome or Edge
 *
 * Optional: DENO_PATH runs submit-ornament in Deno, as Supabase does;
 * E2E_QUALITY=high uses the full 3D scene; E2E_SHOTS=<folder> keeps screenshots.
 */
import { execFile, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, preview, runnerImport } from 'vite';
import { launch, sleep } from './browser.mjs';

const BACKEND_PORT = 54399;
const SITE_PORT = 4199;
const SITE = `http://localhost:${SITE_PORT}/dear-december/`;
const OWNER = { email: 'owner@example.com', password: `test-${Math.random().toString(36).slice(2)}` };
const SHOTS = process.env.E2E_SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

let passed = 0;
function check(condition, what) {
  if (!condition) throw new Error(`Failed: ${what}`);
  passed++;
  console.log(`  ✓ ${what}`);
}
async function until(test, what, ms = 15_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await test()) return check(true, what);
    await sleep(120);
  }
  check(false, what);
}

// ── Backend ─────────────────────────────────────────────────────────────────
const alias = [{ find: /^npm:(@supabase\/supabase-js)@.*$/, replacement: '$1' }];
const load = async (file) => (await runnerImport(join(process.cwd(), file), { configFile: false, resolve: { alias }, logLevel: 'error' })).module;
const { startLocalSupabase, PUBLISHABLE_KEY, SECRET_KEY } = await load('tests/helpers/localSupabase.ts');

const backendUrl = `http://127.0.0.1:${BACKEND_PORT}`;
const edgeEnv = { SUPABASE_URL: backendUrl, SUPABASE_SECRET_KEYS: JSON.stringify({ default: SECRET_KEY }), ALLOWED_ORIGINS: new URL(SITE).origin };
let edgeFunction;
let deno;
if (process.env.DENO_PATH) {
  // The function exactly as Supabase runs it: in Deno, with its npm: import.
  deno = spawn(process.env.DENO_PATH, ['run', '--no-lock', '--node-modules-dir=none', '--allow-net', '--allow-env', 'supabase/functions/submit-ornament/index.ts'], {
    env: { ...process.env, ...edgeEnv, DENO_SERVE_ADDRESS: 'tcp:127.0.0.1:54398' },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  edgeFunction = 'http://127.0.0.1:54398/';
  for (let i = 0; i < 100; i++) {
    if (await fetch(edgeFunction).then(() => true, () => false)) break;
    await sleep(200);
  }
  console.log('submit-ornament is running in Deno');
} else {
  let handler;
  globalThis.Deno = { env: { get: (n) => edgeEnv[n] }, serve: (h) => void (handler = h) };
  await load('supabase/functions/submit-ornament/index.ts');
  edgeFunction = handler;
}
const backend = await startLocalSupabase({ port: BACKEND_PORT, edgeFunction });
await backend.addUser(OWNER.email, OWNER.password, true);

// ── Site ────────────────────────────────────────────────────────────────────
Object.assign(process.env, {
  VITE_SUPABASE_URL: backendUrl,
  VITE_SUPABASE_ANON_KEY: PUBLISHABLE_KEY,
  VITE_SITE_URL: SITE,
  VITE_BASE_PATH: '/dear-december/',
  VITE_DEMO: '',
});
const outDir = mkdtempSync(join(tmpdir(), 'dear-december-e2e-'));
await build({ logLevel: 'error', build: { outDir, emptyOutDir: true } });
const site = await preview({ logLevel: 'error', build: { outDir }, preview: { port: SITE_PORT, strictPort: true, host: 'localhost' } });

const browser = await launch();
const problems = [];
async function visitor(name, viewport) {
  const context = await browser.createBrowserContext();
  await context.overridePermissions(new URL(SITE).origin, ['clipboard-read', 'clipboard-write', 'clipboard-sanitized-write']);
  const page = await context.newPage();
  // No system share sheet in a headless browser: use the copy-link fallback.
  await page.evaluateOnNewDocument(() => Object.defineProperty(navigator, 'share', { value: undefined }));
  await page.setViewport(viewport);
  page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource|WebSocket connection/.test(m.text()) && problems.push(`${name}: ${m.text()}`));
  return page;
}
const text = (page) => page.evaluate(() => document.body.innerText);
const has = (page, needle) => async () => (await text(page)).toLowerCase().includes(needle.toLowerCase());
const shot = async (page, name) => SHOTS && (await page.screenshot({ path: join(SHOTS, `${name}.png`) }));

const QUALITY = process.env.E2E_QUALITY || 'low';
async function open(page, query = `?quality=${QUALITY}`) {
  await page.goto(`${SITE}${query}`, { waitUntil: 'load' });
  await sleep(1200);
  await page.keyboard.press('Escape'); // skip the title card
  await page.locator('::-p-text(Letters open in)').setTimeout(30_000).wait();
  await sleep(1500);
}
async function hang(page, { kind, message, name }) {
  await page.locator('::-p-text(Hang an ornament)').click();
  await page.locator(`::-p-text(${kind})`).click();
  await sleep(500);
  await page.locator('.box__actions .btn--primary').click();
  await page.locator('textarea').wait();
  await sleep(700);
  await page.type('textarea', message);
  await page.type('input[placeholder="your name or nickname"]', name);
  await page.locator('::-p-text(Choose a spot)').click();
  await sleep(1500);
  await page.keyboard.press('ArrowRight');
  await sleep(600);
  await page.locator('::-p-text(Hang my ornament)').click();
}

const checkLive = () =>
  new Promise((resolve) => {
    execFile(process.execPath, ['scripts/check-live.mjs'], { env: { ...process.env, GITHUB_ACTIONS: '' } }, (error, out) => resolve({ code: error ? error.code : 0, out }));
  });

const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const SECRET = 'The password to my heart is marzipan.';

try {
  console.log('\nA brand-new tree');
  const maya = await visitor('computer', DESKTOP);
  const theo = await visitor('phone', PHONE);
  await open(maya);
  await open(theo);
  await sleep(2500);
  check(await has(maya, 'Waiting for its first ornament')(), 'the tree starts with no ornaments');
  check(!(await has(maya, 'demo')()), 'nothing says “demo”');
  await shot(maya, '01-empty-desktop');
  await shot(theo, '01-empty-phone');

  const count = () => maya.$eval('.countdown__digits', (n) => n.innerText);
  const firstCount = await count();
  await until(async () => (await count()) !== firstCount, 'the countdown is running');
  await maya.bringToFront();
  await maya.locator('[aria-label="Share this tree"]').click();
  await until(has(maya, 'Link copied'), 'the share button copies the link');
  check((await maya.evaluate(() => navigator.clipboard.readText())) === SITE, 'and it is this site’s address');
  await maya.locator('[aria-label="Play the music box (carols)"]').click();
  await until(async () => (await maya.$('[aria-label="Stop the music box"]')) !== null, 'the music box starts');
  await maya.locator('[aria-label="Stop the music box"]').click();

  console.log('\nHanging ornaments');
  await hang(maya, { kind: 'Teddy Bear', message: SECRET, name: 'Maya' });
  await until(has(maya, 'Thank you, truly'), 'the computer visitor’s ornament is delivered', 25_000);
  await shot(maya, '02-delivered-desktop');
  await until(has(theo, '1 ornament hung with love'), 'it appears on the phone without refreshing');
  await hang(theo, { kind: 'Snow Globe', message: 'Hello from the bus!', name: 'Theo' });
  await until(has(theo, 'Thank you, truly'), 'the phone visitor’s ornament is delivered', 25_000);
  await shot(theo, '02-delivered-phone');

  console.log('\nPersistence');
  await open(maya);
  await until(has(maya, '2 ornaments hung with love'), 'both are there after a refresh on the computer');
  const third = await visitor('new device', DESKTOP);
  await open(third, '?quality=2d');
  await until(has(third, '2 ornaments hung with love'), 'and on a third, brand-new device (2D view)');
  await shot(third, '03-third-device-2d');
  const rows = await backend.t.admin(`select o.slot, o.pos_x, m.body, m.sender_name from public.ornaments o join public.messages m on m.ornament_id = o.id order by o.created_at`);
  check(rows.length === 2 && rows[0].body === SECRET && rows[0].sender_name === 'Maya' && rows[0].pos_x !== null, 'the database holds each ornament with its letter and coordinates');

  console.log('\nLosing the connection');
  backend.dropConnections();
  await backend.sql(`update public.tree_settings set owner_name = 'Winterfox'`);
  await until(has(theo, 'Winterfox'), 'the phone catches up with what it missed', 30_000);
  await backend.sql(`update public.tree_settings set owner_name = 'Yonina'`);
  backend.setDown(true);
  await third.goto(`${SITE}?quality=2d`, { waitUntil: 'load' });
  await until(has(third, 'hiding in the snow'), 'an unreachable database shows an error, not a sample tree');
  check(!(await has(third, 'demo')()) && !(await has(third, 'Hang an ornament')()), 'and offers nothing that can’t be saved');
  await shot(third, '04-database-down');
  backend.setDown(false);
  await third.close();

  console.log('\nThe owner, before Christmas');
  const owner = await visitor('owner', DESKTOP);
  await owner.goto(`${SITE}#/owner`, { waitUntil: 'load' });
  await owner.locator('input[type=email]').fill(OWNER.email);
  await owner.locator('input[type=password]').fill('not the password');
  await owner.locator('button[type=submit]').click();
  await until(has(owner, 'don’t match'), 'a wrong password is refused');
  await owner.locator('input[type=password]').fill(OWNER.password);
  await owner.locator('button[type=submit]').click();
  await until(has(owner, 'stay sealed until'), 'the owner can sign in');
  await shot(owner, '05-dashboard');
  await owner.goto(`${SITE}#/owner/letters`);
  await until(has(owner, 'waiting. Not even this dashboard'), 'letters are still sealed');
  await owner.goto(`${SITE}#/owner/ornaments`);
  await until(has(owner, 'Theo'), 'ornaments are listed for moderation');
  check(!backend.traffic.join('\n').includes('marzipan'), 'no letter has been sent to any browser');

  await owner.locator('::-p-text(Sign out)').click();
  await owner.locator('input[type=email]').fill(OWNER.email);
  await owner.locator('::-p-text(Email me a sign-in link)').click();
  await until(() => backend.mailbox.length === 1, 'a sign-in link is emailed');
  await owner.goto('about:blank');
  await owner.goto(backend.mailbox[0].link, { waitUntil: 'load' });
  await until(has(owner, 'stay sealed until'), 'and opens the dashboard');
  check(!owner.url().includes('code='), 'without leaving its code in the address bar');
  await owner.goto(`${SITE}#/owner/ornaments`);
  await until(has(owner, 'Theo'), 'still signed in on the next page');

  console.log('\nThe live check (scripts/check-live.mjs)');
  let live = await checkLive();
  check(live.code === 0, 'passes when everything is set up');
  if (process.env.E2E_VERBOSE) console.log(live.out);
  edgeEnv.ALLOWED_ORIGINS = 'https://somewhere-else.example';
  if (!deno) {
    live = await checkLive();
    check(live.code === 1 && live.out.includes('does not accept visitors'), 'notices when the function refuses the site');
  }
  edgeEnv.ALLOWED_ORIGINS = new URL(SITE).origin;
  await backend.sql('grant select on public.messages to anon');
  live = await checkLive();
  check(live.code === 1 && live.out.includes('letters table answered a visitor'), 'notices when letters are exposed');
  await backend.sql('revoke select on public.messages from anon');
  await backend.sql('revoke execute on function public.get_tree() from anon');
  live = await checkLive();
  check(live.code === 1 && live.out.includes('setup.sql'), 'notices when the database isn’t set up');
  await backend.sql('grant execute on function public.get_tree() to anon');

  console.log('\nModeration');
  await theo.locator('::-p-text(Back to the tree)').click();
  await until(has(theo, '2 ornaments hung with love'), 'the phone is back at the tree');
  const before = rows.length;
  const remove = await owner.$$('::-p-text(Remove)');
  await remove.at(-1).click();
  await sleep(500);
  const confirmButtons = await owner.$$('[role=alertdialog] button, [role=dialog] button');
  await confirmButtons.at(-1).click();
  await until(async () => (await backend.t.admin(`select 1 from public.ornaments`)).length === before - 1, 'removing an ornament deletes it');
  await until(has(theo, '1 ornament hung with love'), 'and it disappears from the phone straight away');

  console.log('\nChristmas morning');
  const [left] = await backend.t.admin(`select m.body from public.messages m`);
  await backend.sql(`update public.seasons set year = 2020, unlock_at = '2020-12-25 05:00+00'`);
  await until(has(theo, 'Merry Christmas'), 'the countdown ends for visitors, live');
  check(!(await has(theo, 'Hang an ornament')()), 'no new ornaments after the unlock');
  await owner.goto(`${SITE}#/owner/letters`);
  await owner.reload();
  await until(has(owner, 'Your letters'), 'the owner’s letters open');
  const opener = await owner.$$('::-p-text(Open)');
  if (opener.length) await opener.at(-1).click();
  await sleep(900);
  const seal = await owner.$('::-p-text(Break the seal)');
  if (seal) await seal.click();
  await until(async () => (await text(owner)).includes(left.body), 'and can be read');
  await shot(owner, '06-letter');

  check(problems.length === 0, `no errors in any browser console${problems.length ? `: ${problems.join(' | ')}` : ''}`);
  console.log(`\n${passed} checks passed.\n`);
} catch (error) {
  console.error(`\n${error.message}`);
  if (problems.length) console.error(`Browser errors:\n  ${problems.join('\n  ')}`);
  for (const [i, p] of (await browser.pages()).entries()) await shot(p, `failure-${i}`).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
  await site.close();
  await backend.close();
  deno?.kill();
  rmSync(outDir, { recursive: true, force: true });
}
process.exit();
