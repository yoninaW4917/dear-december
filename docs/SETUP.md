# Setting up the real tree

Everything here happens once and takes about 15 minutes. No step asks you to copy a password or secret key into the repository, a chat or an email. Menu names are from December 2026; Supabase moves things around occasionally.

**Steps 1 to 5 were completed for the real tree on December 13, 2026.** They stay here for reference, or for setting up a fresh project. The repository secrets `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set on GitHub too.

You will need your **project ref**: the 20-letter code in your Supabase dashboard address, `supabase.com/dashboard/project/`**`abcdefghijklmnopqrst`**.

---

## 1. Create the database

1. Open [`supabase/setup.sql`](../supabase/setup.sql) on GitHub and click the **Copy raw file** button (two overlapping squares, top right of the file).
2. In Supabase, open your project → **SQL Editor** (left sidebar) → **+** → **Create a new snippet**.
3. Paste, then click **Run**. If Supabase warns that the query has destructive operations, that is expected (it also *removes* permissions); choose **Run this query**.

You should see one row: `Dear December is ready`, `0` ornaments, letters open `December 25, 2026 00:00 (America/Toronto)`.

If it stops with an error, nothing was changed and you can run it again. "Already installed" means this step is done.

## 2. Create your owner account

1. **Authentication** → **Users** → **Add user** → **Create new user**.
2. Enter your email and a long, unique password (a password manager is ideal). Keep **Auto Confirm User** ticked. Click **Create user**.
3. Back in the **SQL Editor**, open another new snippet, paste all of [`supabase/make-owner.sql`](../supabase/make-owner.sql), change `YOUR-EMAIL-HERE` to the same email, and click **Run**.

You should see your email under `tree_owner`.

## 3. Sign-in settings

From a terminal, `npx supabase@3.6.0 config push --remote=YOUR-PROJECT-REF` applies these from [`supabase/config.toml`](../supabase/config.toml) and shows every change before asking. For a different project, change the ref under `[remotes.production]` first. Or click through them:

1. **Authentication** → **Sign In / Providers** → turn **off** *Allow new users to sign up* → **Save**. Your friends never need an account, and this keeps strangers from making one.
2. **Authentication** → **URL Configuration**:
   - **Site URL**: `https://yoninawu.me/dear-december/`
   - **Redirect URLs** → **Add URL**: `https://yoninawu.me/dear-december/**`

## 4. Deploy the function that hangs ornaments

You need [Node.js](https://nodejs.org) 22 or newer. Open a terminal **in the project folder** and run these one at a time, with your project ref in place of `YOUR-PROJECT-REF`.

Sign in to Supabase (it opens your browser):

```powershell
npx supabase@3.6.0 login
```

Deploy the function (answer yes if it asks to confirm):

```powershell
npx supabase@3.6.0 functions deploy submit-ornament --remote=YOUR-PROJECT-REF --no-verify-jwt --use-api
```

Only accept ornaments from your site:

```powershell
npx supabase@3.6.0 secrets set "ALLOWED_ORIGINS=https://yoninawu.me" --remote=YOUR-PROJECT-REF
```

`--no-verify-jwt` is intentional: visitors have no account, so the function does its own checks. Supabase gives the function its server key automatically. You never handle that key.

If PowerShell says that running scripts is disabled, type `npx.cmd` instead of `npx`.

## 5. Always use https

GitHub → this repository → **Settings** → **Pages** → tick **Enforce HTTPS**.

## 6. Publish

Merging into `main` publishes the site: **Actions** → **Deploy to GitHub Pages** shows progress. To publish again without a change, open that workflow and click **Run workflow**.

The run has three parts:

| Job | If it is red |
| --- | --- |
| `build` | A test failed, or a Supabase secret is missing or wrong. The log names it. The old site stays up. |
| `deploy` | GitHub Pages had a problem. Re-run it. |
| `check-live` | The site is up, but something in Supabase needs attention. The log says what, and which step above fixes it. |

`check-live` looks at your real project exactly as a visitor's browser would. It also tries to read the letters, and goes red if it can. If you publish before finishing steps 1–4 it will be red; finish them, then open **Actions** → **Check the live tree** → **Run workflow**.

## 7. Try it yourself before sharing

1. Open `https://yoninawu.me/dear-december/` on your computer and your phone. The tree should be bare, with its lights, garland and star.
2. Hang an ornament on the phone. It should appear on the computer within a few seconds, without refreshing.
3. Refresh both. It should still be there.
4. Go to `https://yoninawu.me/dear-december/#/owner` and sign in. You should see the ornament listed, and **Letters** should be sealed.
5. Under **Ornaments**, remove your test ornament. It should vanish from the phone.

Then share the link.

---

## Good to know

- **You own the database, so you could peek.** The site, its API and your dashboard all refuse to show a letter before midnight on December 25. But anyone who can sign in to your *Supabase account* can open the `messages` table in the Table Editor. Don't look, and don't share that login.
- **Free Supabase projects pause after about a week without activity.** If the tree says it is "hiding in the snow", open the Supabase dashboard and click **Restore project**. Nothing is lost. The **Check the live tree** workflow visits once a day, which should keep it awake, and GitHub emails you if the check fails.
- **Emailed sign-in links** must be opened in the same browser that asked for them, and Supabase's built-in email only sends a few per hour. The password always works.
- **Extra protection against bots (optional).** Create a free [Cloudflare Turnstile](https://www.cloudflare.com/products/turnstile/) widget for `yoninawu.me`. Add its *site* key on GitHub as an Actions **variable** named `VITE_TURNSTILE_SITE_KEY`, publish again, then store its *secret* key with `npx supabase@3.6.0 secrets set "TURNSTILE_SECRET_KEY=…" --remote=YOUR-PROJECT-REF`.
- **If a secret key ever ends up somewhere public,** replace it in Supabase → Project Settings → API Keys. The build refuses to publish a site that has one in place of the publishable key.
- **Changing the function later:** run the deploy command from step 4 again.
- **Changing the database later:** add a file to `supabase/migrations`, run `npm run db:bundle`, then run just the new file in the SQL Editor.
