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

**Demo mode.** Without Supabase credentials the site runs a clearly labelled demo: sample ornaments, a banner that says *nothing is saved*, and a celebration screen that says the ornament only lives in this tab. Nothing is written to `localStorage`.

## Run it locally

Requirements: Node 22 or newer.

```bash
npm install
npm run dev          # http://localhost:5173, demo mode until .env.local exists
```

To connect a real backend, copy `.env.example` to `.env.local` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (see below). Only `VITE_*` values reach the browser, and all of them are public by design.

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run check` | Typecheck, lint, tests and production build |
| `npm run build` / `npm run preview` | Production build in `dist/` and a local preview of it |
| `npm run screenshots` | Re-captures `docs/screenshots` from a running dev server (uses your installed Chrome or Edge; set `CHROME_PATH` to override) |
| `npm run og-image` | Re-renders `public/og-image.png` (social preview) and `public/apple-touch-icon.png` |

## Set up Supabase

1. **Create a project** at [supabase.com](https://supabase.com) (the free tier is plenty).

2. **Create the schema.** Either paste [`supabase/migrations/20261212000000_dear_december.sql`](supabase/migrations/20261212000000_dear_december.sql) into the SQL editor and run it, or with the CLI:
   ```bash
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push
   ```
   It creates the tables, row level security, the owner functions, realtime publication, and the first season (unlocking at midnight on December 25, 2026, America/Toronto).

3. **Create the owner account.** Authentication → Users → *Add user* → *Create new user*, with your email and a strong password (tick *Auto confirm*). Then, in the SQL editor:
   ```sql
   insert into public.owners (user_id)
   select id from auth.users where email = 'you@example.com';
   ```
   Being signed in is not enough: only users listed in `owners` can use the dashboard, and that check runs inside Postgres.

4. **Lock down sign-ups and set the URLs.** Authentication → Sign In / Providers: turn off *Allow new users to sign up*. Authentication → URL Configuration:
   - Site URL: `https://<user>.github.io/dear-december/`
   - Redirect URLs: `https://<user>.github.io/dear-december/**` and `http://localhost:5173/**`

5. **Deploy the edge function and its secrets.**
   ```bash
   npx supabase secrets set RATE_LIMIT_SALT=$(openssl rand -hex 32)
   npx supabase secrets set ALLOWED_ORIGINS=https://<user>.github.io,http://localhost:5173
   npx supabase functions deploy submit-ornament --no-verify-jwt
   ```
   `--no-verify-jwt` is intentional: visitors have no accounts, so the function does its own validation, bot checks and rate limiting. `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are injected by Supabase and never leave the server.

6. **Optional: Cloudflare Turnstile.** Create a widget, then `npx supabase secrets set TURNSTILE_SECRET_KEY=…` and set `VITE_TURNSTILE_SITE_KEY` in the frontend. Without it, the honeypot, minimum compose time and rate limits still apply.

7. Put the project URL and the **anon** key (Project Settings → API) into `.env.local` and into the GitHub variables below. Never use the service-role key in the frontend.

There is also a manual workflow, **Deploy Supabase backend** (`.github/workflows/supabase.yml`), which runs `db push` and deploys the function when you add the `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF` and `SUPABASE_DB_PASSWORD` repository secrets.

## Deploy to GitHub Pages

1. Repository Settings → Pages → *Build and deployment* → Source: **GitHub Actions**.
2. Settings → Secrets and variables → Actions → **Variables** tab, add:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - optional: `VITE_TURNSTILE_SITE_KEY`, `VITE_SITE_URL`, `VITE_BASE_PATH`
3. Push to `main` (or run **Deploy to GitHub Pages** by hand). The workflow typechecks, lints, tests, builds and publishes `dist/`.

The base path is taken from the Pages configuration, so `https://<user>.github.io/dear-december/` works out of the box. Routing uses the URL hash (`#/owner`), so refreshing any page works on static hosting without a 404 trick. Without the two Supabase variables the deployed site is the labelled demo.

## Use a custom subdomain

For example `december.example.com`:

1. At your DNS provider, add a `CNAME` record from `december` to `<user>.github.io`.
2. Settings → Pages → *Custom domain*: enter `december.example.com`, wait for the DNS check, then tick *Enforce HTTPS*.
3. Set the Actions variables `VITE_BASE_PATH=/` and `VITE_SITE_URL=https://december.example.com/`. The workflow also picks the base path up from Pages automatically.
4. Add `https://december.example.com` to `ALLOWED_ORIGINS`, and `https://december.example.com/**` to the Supabase redirect URLs (and make it the Site URL).
5. Re-run the deploy workflow.

## Running the tree

**Sign in.** Open `…/#/owner` (or *More (⋯) → For {your name}* on the tree).

**Change the name on the tree.** Dashboard → Appearance → *Your name on the tree*.

**Change the unlock date or time zone.** Dashboard → Season & archive → *This season*. The time is entered as wall-clock time in the chosen zone (DST-safe). Or, from the SQL editor:
```sql
update public.seasons set unlock_at = timestamp '2026-12-25 00:00' at time zone 'America/Toronto', timezone = 'America/Toronto'
where id = public.current_season_id();
```
New ornaments stop automatically at the unlock moment, and letters become readable to the owner at that moment. Both checks run in the database.

**Start next year's tree.** Dashboard → Season & archive → *Start a new season* (year, unlock time, zone). The current season is archived: its ornaments leave the public tree, and its letters stay readable in the archive (with JSON and CSV export).

**Pause submissions.** Dashboard → Overview → *Accepting new ornaments*.

**Hand the tree to someone else.** Create their user (step 3 above), then:
```sql
insert into public.owners (user_id) select id from auth.users where email = 'new@example.com';
delete from public.owners where user_id = (select id from auth.users where email = 'old@example.com');
```

## Security model

Letters are protected by the database itself, not by the interface.

- **Public metadata is separate from private letters.** `ornaments` holds what anyone may see (kind, colour, finish, slot, the public name if signed). Letters, secret names and moderation data live in `messages` and `submission_meta`. Both have row level security on, **no policies**, and every table privilege revoked from `anon` and `authenticated`. There is no query a browser can make that returns them.
- **Only the owner, only after unlock.** The single read path is `owner_read_letters()`, a `security definer` function that checks `assert_owner()` (membership in `owners`) and that `now() >= unlock_at` for that season, all inside Postgres. Before that moment it raises `letters_sealed`. Owner functions are not executable by `anon` at all.
- **Visitors cannot write tables.** Submissions go to the `submit-ornament` edge function. It validates the request against the shared schema (kinds, colours, finishes, slots, length limits, control and bidi characters stripped, link and spam heuristics), checks a honeypot, a minimum compose time and optional Turnstile, and hashes the IP with a secret salt (the raw IP is never stored). It then calls `create_ornament` with the service role, which inserts the ornament, its letter and its metadata in **one transaction**, under an advisory lock so slot choice and rate limits are race-free. Rate limits are 3 per visitor per 10 minutes, 12 per day, plus a global flood guard; the tree also caps at 207 ornaments.
- **Realtime** publishes only `ornaments`, `tree_settings` and `seasons`, and the RLS policies above apply to it. Letters are never published.
- **Rendering.** All user text is rendered as React text (never as HTML). CSV exports neutralise spreadsheet formulas.
- **Secrets.** The frontend only ever holds the public URL and anon key. The service-role key exists only inside the edge function's environment. `.env*` files are git-ignored (except `.env.example`).
- **Owner auth** is Supabase Auth with sign-ups disabled. There is no password in the frontend.

`tests/database.test.ts` runs the real migration in PGlite and checks these rules as `anon`, a non-owner user and the owner: no letter reads before unlock, no direct writes, owner-only functions, the atomic insert and the rate limits.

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
tests/          Database (PGlite), tree geometry, and validation / time / CSV tests
scripts/        Screenshot and social-image capture
```

- **One source of truth for rules.** `supabase/functions/_shared` (catalogue, slots, limits, validation) is used by the edge function and by the browser, so instant feedback matches what the server enforces.
- **Adaptive quality.** `src/lib/device.ts` picks a tier from the GPU, memory, screen and `prefers-reduced-motion`; a software renderer or a lost WebGL context drops to the 2D painter. Pixel ratio, branch detail, snow density, bloom and frame rate scale with the tier (low-end devices render at 30 fps without post-processing). Rendering stops while a dialog covers the tree and in background tabs.
- **Accessibility.** Every ornament is also a real button in a visually hidden list, so the tree can be explored with a keyboard or screen reader. Dialogs trap focus and close with Escape, placement works with arrow keys, motion respects `prefers-reduced-motion`, and sound is off until asked for.

## Quality checks

```bash
npm run check
```

runs `tsc`, ESLint, Vitest (database rules, tree geometry, validation, time zones, CSV) and the production build. CI runs the same on every pull request.

## License

[MIT](LICENSE). The carols are traditional and in the public domain; all ornaments, sounds and artwork are original to this project.
