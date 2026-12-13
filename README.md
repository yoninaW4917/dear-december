# Dear December

*Little ornaments. Lovely people. A December to remember.*

A little corner of the internet where Christmas memories grow, one ornament at a time.

Friends open a link, choose an ornament from a wooden box, write a letter and hang it on a glowing 3D tree. The letters stay sealed (in the database, not just on screen) until midnight on Christmas Day, when the tree's owner unwraps them one wax seal at a time.

| Desktop | Mobile |
| --- | --- |
| ![The tree at night](docs/screenshots/desktop-tree.png) | ![The tree on a phone](docs/screenshots/mobile-tree.png) |
| ![The ornament box](docs/screenshots/desktop-ornament-box.png) | ![The ornament box on a phone](docs/screenshots/mobile-ornament-box.png) |
| ![Writing a letter](docs/screenshots/desktop-letter.png) | ![Choosing a spot on a phone](docs/screenshots/mobile-placement.png) |
| ![Opening a letter on Christmas Day](docs/screenshots/desktop-reveal-letter.png) | ![Delivered](docs/screenshots/mobile-delivered.png) |

More in [`docs/screenshots`](docs/screenshots): placement, the 2D fallback, the owner dashboard and the sealed envelope.

---

## Contents

- [What's inside](#whats-inside)
- [Run it locally](#run-it-locally)
- [Set up Supabase](#set-up-supabase)
- [Deploy to GitHub Pages](#deploy-to-github-pages)
- [Use a custom subdomain](#use-a-custom-subdomain)
- [Running the tree](#running-the-tree) (owner, unlock date, new seasons)
- [Security model](#security-model)
- [Architecture](#architecture)
- [Quality checks](#quality-checks)

## What's inside

**For visitors (no account, ever)**
- A lush, procedurally grown 3D fir (Three.js / React Three Fiber) with fairy lights, bloom, a gold bead garland, snowfall with parallax and a forest at dusk. Drag to turn, pinch or scroll to zoom, tap an ornament to see who hung it.
- An **ornament box** that opens with a lid animation: 26 original ornaments (glass baubles, a kugel, a gingerbread house, a rocking horse, a snow globe, a hot-air balloon and more), each with its own colours and finishes (glass, satin, metallic, glitter, velvet, pearl) and a live 3D preview.
- A letter on textured stationery, signed with a name, a **secret** name (only revealed on Christmas Day) or **anonymously**.
- Choosing a spot: glowing free branches, tap or use the arrow keys; spots can never overlap, and the server picks the nearest free one if someone else got there first.
- A hanging animation, a wax-seal "Delivered" moment and a share button.
- Countdown, a live ornament counter (realtime), a music box playing public-domain carols (off by default), sound effects with mute, a day/night toggle and a few small surprises: try the star and the presents, and keep an eye on the sky.
- A **2D painted fallback** for older phones and GPUs, chosen automatically (or with `?quality=2d`). `?quality=low|medium|high` forces a 3D tier.

**For the owner**
- A separate dashboard at `#/owner`, signed in with Supabase Auth (password or magic link; sign-ups are disabled).
- Totals and recent arrivals, a searchable ornament list with removal, an open/close switch for submissions, appearance settings (name, lights, topper, snow, scene, garland), the unlock date and time zone, JSON and CSV export, and **archive and start a new season**. Past seasons stay readable in the archive.
- From the unlock moment: an envelope grid, and on the tree itself every ornament opens its letter. The reveal is an envelope, a wax seal that breaks and paper that unfolds.

**Demo mode is for development only.** `npm run dev` without credentials shows a clearly labelled sample tree where nothing is saved. A production build contains none of it: it refuses to build without its Supabase settings, and if the database can't be reached, visitors see an error, never sample ornaments. (`VITE_DEMO=true npm run build` makes a labelled demo build on purpose.)

## Run it locally

Requirements: Node 22 or newer.

```bash
npm install
npm run dev          # http://localhost:5173, demo mode until .env.local exists
```

To connect a real backend, copy `.env.example` to `.env.local` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (see below), and add `http://localhost:5173` to the function's `ALLOWED_ORIGINS`. Only `VITE_*` values reach the browser, and all of them are public by design.

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run check` | Typecheck, lint, tests and production build (needs the two Supabase settings) |
| `npm run test:e2e` | Drives the production build in a real browser against a local Supabase stand-in |
| `npm run check:live` | Checks the real Supabase project and the published site, as a visitor |
| `npm run db:bundle` | Regenerates `supabase/setup.sql` from the migrations |
| `npm run build` / `npm run preview` | Production build in `dist/` and a local preview of it |
| `npm run screenshots` | Re-captures `docs/screenshots` from a running dev server (uses your installed Chrome or Edge; set `CHROME_PATH` to override) |
| `npm run og-image` | Re-renders `public/og-image.png` (social preview) and `public/apple-touch-icon.png` |

## Set up Supabase

**[docs/SETUP.md](docs/SETUP.md) is the step-by-step guide**, with every click and command. In short:

1. Run [`supabase/setup.sql`](supabase/setup.sql) in the SQL Editor. It creates the tables, every permission, the owner functions, the realtime publication and the first season (unlocking at midnight on December 25, 2026, America/Toronto). The tree starts empty.
2. Create your user under Authentication → Users, then run [`supabase/make-owner.sql`](supabase/make-owner.sql) with your email. Being signed in is not enough: only users listed in `owners` can use the dashboard, and that check runs inside Postgres.
3. Turn off sign-ups, and set the Site URL and redirect URL.
4. Deploy the `submit-ornament` edge function and set `ALLOWED_ORIGINS`.

`setup.sql` is generated from `supabase/migrations` by `npm run db:bundle`. It doesn't rely on Supabase's "automatically expose new tables" setting: every grant is explicit, and the result is the same with it on or off.

## Deploy to GitHub Pages

1. Repository Settings → Pages → *Build and deployment* → Source: **GitHub Actions**, and tick *Enforce HTTPS*.
2. Settings → Secrets and variables → Actions → **Repository secrets**:
   - `VITE_SUPABASE_URL`: the project URL
   - `VITE_SUPABASE_ANON_KEY`: the **publishable** key. It ends up in the public site, so never a secret key (the build refuses one).
3. Merge to `main` (or run **Deploy to GitHub Pages** by hand). The workflow typechecks, lints, tests, builds, publishes, then checks the live site and database.

Optional Actions **variables**: `VITE_TURNSTILE_SITE_KEY`, `VITE_SITE_URL`, `VITE_BASE_PATH`. The base path and address otherwise come from the Pages configuration. Routing uses the URL hash (`#/owner`), so refreshing any page works on static hosting without a 404 trick.

## Use a custom subdomain

For example `december.example.com`:

1. At your DNS provider, add a `CNAME` record from `december` to `<user>.github.io`.
2. Settings → Pages → *Custom domain*: enter `december.example.com`, wait for the DNS check, then tick *Enforce HTTPS*.
3. The workflow picks the new address and path up from Pages. (Override them with the Actions variables `VITE_SITE_URL` and `VITE_BASE_PATH` if you need to.)
4. Add `https://december.example.com` to `ALLOWED_ORIGINS`, and `https://december.example.com/**` to the Supabase redirect URLs (and make it the Site URL).
5. Re-run the deploy workflow.

## Running the tree

**Sign in.** Open `…/#/owner` (or *More (⋯) → For {your name}* on the tree).

**Change the name on the tree.** Dashboard → Appearance → *Your name on the tree*.

**Change the unlock date or time zone.** Dashboard → Season & archive → *This season*. The time is entered as wall-clock time in the chosen zone (DST-safe). It can move later, and back again, but never earlier than midnight on December 25 of that season's year in Toronto: the database refuses, so letters can't be opened early even from the dashboard. (That floor is the `earliest_unlock` function in the migrations.)

New ornaments stop automatically at the unlock moment, and letters become readable to the owner at that moment. Both checks run in the database.

**Start next year's tree.** Dashboard → Season & archive → *Start a new season* (year, unlock time, zone). The current season is archived: its ornaments leave the public tree, and its letters stay readable in the archive (with JSON and CSV export).

**Pause submissions.** Dashboard → Overview → *Accepting new ornaments*.

**Hand the tree to someone else.** Create their user (step 2 above), then:
```sql
insert into public.owners (user_id) select id from auth.users where email = 'new@example.com';
delete from public.owners where user_id = (select id from auth.users where email = 'old@example.com');
```

## Security model

Letters are protected by the database itself, not by the interface.

- **Public metadata is separate from private letters.** `ornaments` holds what anyone may see (kind, colour, finish, slot, the public name if signed). Letters, secret names and moderation data live in `messages` and `submission_meta`. Both have row level security on, **no policies**, and no table privileges for `anon`, `authenticated` or even the service role. There is no query a browser can make that returns them.
- **Only the owner, only after unlock.** The single read path is `owner_read_letters()`, a `security definer` function that checks `assert_owner()` (membership in `owners`) and that `now() >= unlock_at` for that season, all inside Postgres. Before that moment it raises `letters_sealed`. The unlock time itself can't be set earlier than Christmas Day. Owner functions are not executable by `anon` at all.
- **Visitors cannot write tables.** Submissions go to the `submit-ornament` edge function. It validates the request against the shared schema (kinds, colours, finishes, slots, length limits, control and bidi characters stripped, link and spam heuristics), checks a honeypot, a minimum compose time and optional Turnstile, and hashes the IP with a secret salt (the raw IP is never stored). It then calls `create_ornament` with the service role, which inserts the ornament, its letter and its metadata in **one transaction**, under an advisory lock so slot choice and rate limits are race-free. Rate limits are 8 per internet address per 10 minutes and 40 per day (a campus or phone network often shares one address), plus 30 per minute and 120 per hour across everyone; the same letter sent twice counts once, and the tree caps at 207 ornaments.
- **No ornament without its letter.** Besides the single transaction, a deferred foreign key makes the pair inseparable whatever writes the row. The ornament's coordinates are filled in from the database's own list of places, never from the visitor.
- **Realtime** publishes only `ornaments`, `tree_settings` and `seasons`, and the RLS policies above apply to it. Letters are never published.
- **Rendering.** All user text is rendered as React text (never as HTML). CSV exports neutralise spreadsheet formulas.
- **Secrets.** The frontend only ever holds the public URL and publishable key. The server key exists only inside the edge function's environment, where Supabase puts it. A build with a secret key in the public slot fails. `.env*` files are git-ignored (except `.env.example`).
- **Owner auth** is Supabase Auth with sign-ups disabled. There is no password in the frontend.

- **What this can't do.** Whoever can sign in to the Supabase *account* administers the database and can read any table in its dashboard, at any time. The seal protects letters from visitors, from other signed-in users and from the site's own dashboard, not from the database administrator.

`tests/database.test.ts` runs the real migrations in PGlite and checks these rules as `anon`, a non-owner user and the owner, including the exact list of grants. `tests/backend.test.ts` does the same through the official Supabase client and the real edge function over HTTP and WebSocket, and checks that no letter ever crosses the wire before Christmas. `npm run check:live` repeats the visitor's side against the hosted project.

## Architecture

```
src/
  pages/        TreePage (the experience), OwnerPage
  scene/        3D: Tree (instanced needles + shaders), Ornaments, Placement, Topper,
                Snow, World (sky, forest, ground), Effects (bloom, AgX), CameraRig, Director
  tree/         Procedural fir: silhouette, branch generator and the 207 ornament slots
  ornaments/    Ornament catalogue, 2D SVG art, 3D builders and materials
  fallback/     2D canvas painter used when WebGL is weak or missing
  components/   HUD, ornament box, letter composer, placement bar, celebration, letter reveal
  owner/        Dashboard sections and settings
  flow/         Visitor flow: slot picking, hanging, view state
  services/     Supabase services and the in-memory demo services (same interface)
  state/        zustand stores (experience, tree, preferences)
  audio/        Web Audio engine and public-domain carol melodies
  lib/          Time zones, device tiers, CSV, sharing, routing
supabase/
  migrations/   Schema, RLS and SQL functions
  functions/    submit-ornament edge function; _shared is imported by the browser too
tests/          Database and backend (PGlite), tree geometry, and validation / time / CSV tests;
                helpers/localSupabase.ts is the local Supabase stand-in
scripts/        Browser test, live check, SQL bundle, screenshot and social-image capture
```

- **One source of truth for rules.** `supabase/functions/_shared` (catalogue, slots, limits, validation) is used by the edge function and by the browser, so instant feedback matches what the server enforces.
- **Adaptive quality.** `src/lib/device.ts` picks a tier from the GPU, memory, screen and `prefers-reduced-motion`; a software renderer or a lost WebGL context drops to the 2D painter. Pixel ratio, branch detail, snow density, bloom and frame rate scale with the tier (low-end devices render at 30 fps without post-processing). Rendering stops while a dialog covers the tree and in background tabs.
- **Accessibility.** Every ornament is also a real button in a visually hidden list, so the tree can be explored with a keyboard or screen reader. Dialogs trap focus and close with Escape, placement works with arrow keys, motion respects `prefers-reduced-motion`, and sound is off until asked for.

## Quality checks

```bash
npm run check
```

runs `tsc`, ESLint, Vitest (database rules, the backend through the real client, tree geometry, validation, time zones, CSV) and the production build. CI runs the same on every pull request. `npm run test:e2e` goes further: two visitors, the owner, a lost connection, an unreachable database and Christmas morning, in a real browser.

## License

[MIT](LICENSE). The carols are traditional and in the public domain; all ornaments, sounds and artwork are original to this project.
