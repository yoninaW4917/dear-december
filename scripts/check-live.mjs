/**
 * Asks the real Supabase project (and the published site) whether the tree
 * works, using only what every visitor's browser has: the public URL and key.
 * Nothing is written. Runs after each deploy; run it yourself with
 *
 *   npm run check:live          (reads .env.local)
 *
 * Besides "does it work?", it tries to read the letters in every way a curious
 * visitor could, and fails if any of them succeeds.
 */
import { existsSync } from 'node:fs';

if (existsSync('.env.local')) process.loadEnvFile('.env.local');

const key = (process.env.VITE_SUPABASE_ANON_KEY ?? '').trim();
const rawUrl = (process.env.VITE_SUPABASE_URL ?? '').trim();
const site = (process.env.VITE_SITE_URL || 'https://yoninawu.me/dear-december/').replace(/\/?$/, '/');

let failures = 0;
const ok = (text) => console.log(`  ✓ ${text}`);
const warn = (text) => console.log(`  ! ${text}`);
const fail = (text, fix) => {
  failures++;
  console.log(`  ✗ ${text}\n      → ${fix}`);
  if (process.env.GITHUB_ACTIONS) console.log(`::error::${text} ${fix}`);
};

if (!key || !rawUrl) {
  fail('The Supabase settings are missing.', 'Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (repository secrets, or .env.local on your computer).');
  process.exit(1);
}
let url;
try {
  url = new URL(rawUrl).origin;
} catch {
  fail('VITE_SUPABASE_URL is not a web address.', 'It looks like https://your-project-ref.supabase.co');
  process.exit(1);
}

/** Never throws: a network failure comes back as status 0. */
async function request(address, init = {}) {
  try {
    const res = await fetch(address, { ...init, signal: AbortSignal.timeout(20_000) });
    const text = await res.text();
    let body = null;
    try {
      body = JSON.parse(text);
    } catch {
      /* not JSON */
    }
    return { status: res.status, headers: res.headers, text, body };
  } catch (error) {
    return { status: 0, headers: new Headers(), text: String(error?.cause?.code ?? error?.message ?? error), body: null };
  }
}

const api = (path, init = {}) =>
  request(`${url}${path}`, { ...init, headers: { apikey: key, 'Content-Type': 'application/json', ...init.headers } });
const rpc = (name, args = {}) => api(`/rest/v1/rpc/${name}`, { method: 'POST', body: JSON.stringify(args) });

// ─── The tree ───────────────────────────────────────────────────────────────
console.log('\nThe tree');
const tree = await rpc('get_tree');
if (tree.status === 0) {
  fail(`Supabase did not answer (${tree.text}).`, 'Check VITE_SUPABASE_URL, and that the project is not paused in the Supabase dashboard.');
} else if (tree.status === 401 && tree.body?.code !== '42501') {
  fail('Supabase refused the public key.', 'Copy the publishable key again: Supabase → Project Settings → API Keys.');
} else if (tree.status === 404) {
  fail('The database is not set up yet.', 'Run supabase/setup.sql in the Supabase SQL Editor (docs/SETUP.md, step 1).');
} else if (tree.status !== 200 || !tree.body?.season) {
  fail(`The tree could not be loaded (HTTP ${tree.status} ${tree.body?.code ?? ''}).`, 'Run supabase/setup.sql in the Supabase SQL Editor (docs/SETUP.md, step 1).');
} else {
  const { ornaments, season, settings } = tree.body;
  ok(`${settings.owner_name}’s tree answers, with ${ornaments.length} ornament${ornaments.length === 1 ? '' : 's'}`);
  ok(`Letters open ${new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeStyle: 'short', timeZone: season.timezone }).format(new Date(season.unlock_at))} (${season.timezone})`);
}
const installed = tree.status === 200;

// ─── Privacy ────────────────────────────────────────────────────────────────
if (installed) {
  console.log('\nWhat a curious visitor can get at');
  const refused = (r) => r.status === 401 || r.status === 403 || r.status === 404;
  for (const [table, what] of [
    ['messages', 'letters'],
    ['submission_meta', 'visitor details'],
    ['owners', 'owner account'],
  ]) {
    const r = await api(`/rest/v1/${table}?select=*&limit=1`);
    if (refused(r)) ok(`The ${what} can’t be read (HTTP ${r.status})`);
    else if (r.status === 0) fail(`Couldn’t check the ${what}.`, 'Run this check again.');
    else fail(`The ${what} table answered a visitor (HTTP ${r.status}).`, 'Close submissions and run supabase/setup.sql again on a fresh project, or ask for help before sharing the link.');
  }
  const joined = await api('/rest/v1/ornaments?select=*,messages!messages_ornament_id_fkey(*)&limit=1');
  if (joined.status >= 300) ok(`Letters can’t be pulled in through the ornaments (HTTP ${joined.status})`);
  else if (joined.status === 0) fail('Couldn’t check the letters through the ornaments.', 'Run this check again.');
  else fail('Letters can be reached through the ornaments table.', 'Do not share the link yet; the database permissions are wrong.');
  for (const fn of ['owner_read_letters', 'owner_list_ornaments', 'owner_overview']) {
    const r = await rpc(fn);
    if (refused(r)) ok(`${fn} refuses visitors (HTTP ${r.status})`);
    else fail(`${fn} answered a visitor (HTTP ${r.status}).`, 'Do not share the link yet; the database permissions are wrong.');
  }
  // An empty object breaks several rules, so this can't create anything even if it were allowed.
  const write = await api('/rest/v1/ornaments', { method: 'POST', body: '{}' });
  if (write.status === 401 || write.status === 403) ok(`Ornaments can’t be written directly (HTTP ${write.status})`);
  else fail(`Writing to the ornaments table was not refused (HTTP ${write.status}).`, 'Do not share the link yet; the database permissions are wrong.');
}

// ─── Live updates ───────────────────────────────────────────────────────────
/** Joins the same realtime channel the site uses, and waits for the server to confirm it. */
function realtime() {
  return new Promise((resolve) => {
    const socket = new WebSocket(`${url.replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${encodeURIComponent(key)}&vsn=2.0.0`);
    const done = (result) => {
      clearTimeout(timer);
      socket.close();
      resolve(result);
    };
    const timer = setTimeout(() => done('no confirmation within 30 seconds'), 30_000);
    socket.onerror = () => done('the connection was refused');
    socket.onopen = () => {
      const config = {
        broadcast: { ack: false, self: false },
        presence: { key: '', enabled: false },
        private: false,
        postgres_changes: [{ event: 'INSERT', schema: 'public', table: 'ornaments' }],
        postgres_changes_options: { wait: true },
      };
      socket.send(JSON.stringify(['1', '1', 'realtime:live-check', 'phx_join', { config, access_token: key }]));
    };
    socket.onmessage = ({ data }) => {
      const [, ref, , event, payload] = JSON.parse(String(data));
      if (event === 'phx_reply' && ref === '1') done(payload.status === 'ok' ? null : JSON.stringify(payload.response).slice(0, 200));
    };
  });
}
if (installed) {
  console.log('\nLive updates');
  const problem = await realtime();
  if (problem) fail(`New ornaments won’t appear live: ${problem}.`, 'In Supabase, open Database → Publications → supabase_realtime and check that ornaments, tree_settings and seasons are switched on.');
  else ok('New ornaments appear without refreshing');
}

// ─── Hanging ornaments ──────────────────────────────────────────────────────
console.log('\nHanging ornaments');
const origin = new URL(site).origin;
const functionUrl = '/functions/v1/submit-ornament';
const preflight = await api(functionUrl, {
  method: 'OPTIONS',
  headers: { Origin: origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'apikey,content-type,x-client-info' },
});
// An empty letter is turned away by the "too quick" rule before anything is saved.
const probe = await api(functionUrl, { method: 'POST', headers: { Origin: origin }, body: '{}' });
const DEPLOY = 'Deploy it with the command in docs/SETUP.md, step 4.';
if (probe.status === 404) fail('The submit-ornament function is not deployed.', DEPLOY);
else if (probe.status === 401) fail('The submit-ornament function asks visitors to sign in.', `It was deployed without --no-verify-jwt. ${DEPLOY}`);
else if (probe.body?.code === 'not_configured') fail('The submit-ornament function has no server key.', 'Open the function in the Supabase dashboard and check that its default secrets exist.');
else if (probe.body?.code === 'origin_not_allowed') fail(`The function does not accept visitors from ${origin}.`, `Set the ALLOWED_ORIGINS secret to ${origin} (docs/SETUP.md, step 4).`);
else if (probe.status === 400 && probe.body?.code === 'too_quick') {
  ok('The submit-ornament function is deployed and public');
  const allowed = preflight.headers.get('access-control-allow-origin');
  if (allowed === origin) ok(`Browsers on ${origin} may use it`);
  else if (allowed === '*') warn(`It accepts requests from any website. Set ALLOWED_ORIGINS to ${origin} (docs/SETUP.md, step 4).`);
  else fail(`Browsers on ${origin} are blocked (allowed: ${allowed}).`, `Set the ALLOWED_ORIGINS secret to ${origin}.`);
} else fail(`The submit-ornament function gave an unexpected answer (HTTP ${probe.status}).`, 'Look at its logs: Supabase → Edge Functions → submit-ornament → Logs.');

// ─── Owner account ──────────────────────────────────────────────────────────
console.log('\nOwner sign-in');
const auth = await api('/auth/v1/settings');
if (auth.status !== 200) warn(`Couldn’t read the sign-in settings (HTTP ${auth.status}).`);
else if (auth.body?.disable_signup) ok('New accounts are switched off');
else warn('Anyone can create an account (they still can’t read letters). Switch off sign-ups: docs/SETUP.md, step 3.');

// ─── The published site ─────────────────────────────────────────────────────
console.log('\nThe site');
const page = await request(site);
if (page.status !== 200) fail(`${site} answered HTTP ${page.status} ${page.status === 0 ? page.text : ''}`, 'Check Settings → Pages on GitHub, and that HTTPS works for your domain.');
else {
  ok(`${site} is up`);
  const scripts = [...page.text.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map((m) => new URL(m[1], site).href);
  const assets = await Promise.all(scripts.map((s) => request(s)));
  const broken = scripts.filter((_, i) => assets[i].status !== 200);
  if (scripts.length && !broken.length) ok(`All ${scripts.length} of its scripts and styles load`);
  else fail(`${broken.length || 'All'} scripts or styles are missing.`, 'Check VITE_BASE_PATH: it must match the path in the site’s address.');
  if (assets.some((a) => a.text.includes(url))) ok('It is built for this Supabase project');
  else fail('The published site was not built with this Supabase project.', 'Re-run the “Deploy to GitHub Pages” workflow on main.');
  const insecure = await request(site.replace('https:', 'http:'), { redirect: 'manual' });
  if (insecure.status === 200) warn('The http:// address doesn’t redirect to https://. Tick “Enforce HTTPS” in Settings → Pages.');
}

console.log(failures ? `\n${failures} thing${failures === 1 ? '' : 's'} to fix before sharing the tree.\n` : '\nThe tree is ready to share.\n');
process.exit(failures ? 1 : 0);
