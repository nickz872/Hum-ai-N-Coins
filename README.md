# Humanitarian Treasury Wallet

A mobile-first community wallet built with Next.js App Router, TypeScript, and Supabase Postgres. Repository name: **Hum+ai+N Coins Wallet**.

**Play units only. No cash value. Cannot be exchanged for US dollars or any other currency.**

No payment processors, bank connections, cryptocurrency, purchases, cash-outs, or conversions are included.

## Deploy from your phone

### 1. Create a Supabase project

1. Sign in at [supabase.com/dashboard](https://supabase.com/dashboard) and choose **New project**.
2. Choose a project name, region, and database password; keep the password private.
3. Once the project is ready, open **SQL Editor → New query**.
4. Open [`supabase/migrations/202612080001_wallet.sql`](supabase/migrations/202612080001_wallet.sql) in this repository, copy its complete contents into the SQL Editor, and choose **Run**. Run the migration once on a new project. It creates the tables, permissions, functions, and starting treasury.
5. In the project's connection/API settings, copy the **Project URL** and the server **service_role key**. Do not use the anon/publishable key in place of the service role key. Do not post the service role key in chat, source code, or GitHub.

No Supabase Auth provider, email setup, browser Supabase client, Realtime publication, or Supabase anon key is needed. Keep the Supabase Data API enabled; the server uses its RPC endpoint.

With the Supabase CLI instead of SQL Editor: link your project, then run `supabase db push`. Migration files are in `supabase/migrations/`.

### 2. Import into Vercel

1. At [vercel.com/new](https://vercel.com/new), import this GitHub repository.
2. Select **Next.js**, keep the repository root as the root directory, and use **Node.js 24.x** (22.x also meets the app's requirements).
3. The build command is `npm run build`; Next.js manages the output directory.
4. Add these three environment variables. Make the server-only values sensitive in Vercel. Configure each deployment environment you intend to use.

| Variable                    | Value                                           | Browser access             |
| --------------------------- | ----------------------------------------------- | -------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`  | Your Supabase project URL                       | Public URL; no credentials |
| `SUPABASE_SERVICE_ROLE_KEY` | Your Supabase server service-role key           | Server only                |
| `SESSION_SECRET`            | At least 32 cryptographically random characters | Server only                |

Generate a session secret using a password manager's random generator, or run `openssl rand -base64 48` locally. Use a different secret and a separate Supabase test project for preview/testing deployments. Rotating `SESSION_SECRET` signs everyone out and changes the keyed IP digests used by the login limiter.

5. Choose **Deploy**. If you add/change variables after a build, redeploy.
6. **Open the new site yourself and register your own full name and birthday before sharing the URL. The first wallet becomes the permanent admin.** There is intentionally no admin selection field or promotion endpoint.

The app enforces same-origin JSON POST requests, including on Vercel preview domains. The login limiter uses Vercel's edge-supplied `x-vercel-forwarded-for` header. Outside Vercel, all local/non-Vercel attempts deliberately share one limit; configure a trusted host-specific IP mechanism before using another production host. Missing/invalid edge IPs share a conservative fallback bucket.

## Use the wallet

- Enter a full name and date of birth to create or reopen a wallet. Names are trimmed, repeated spaces collapsed, and lowercased for matching. The display name retains its original case.
- A registered name with a different DOB shows: **That name is already registered with a different date of birth.**
- The admin releases a chosen number of units **to every existing wallet, including the admin**. For 3 wallets and a release of 100, each wallet gets 100 and the treasury decreases by 300.
- Members can send their existing units to another wallet. New wallets always start with zero; joining later does not receive past releases.
- Wallet balances and community activity refresh every 5 seconds while the page is visible, and immediately after your actions or returning to the tab.
- Use the moon/sun button to switch themes. It initially follows the device preference and remembers your choice on that device.

The sign-in method is intentionally simple: anyone who knows someone's full name and birthday can enter that wallet. Birthdays are not strong secrets; a salted bcrypt hash and rate limiting do not turn this into identity verification. Each normalized name belongs to one wallet, so two people with the same name need distinct name entries. All signed-in members can view all wallet display names, balances, and the latest 60 activity entries. Only the admin receives the treasury balance. There is no password recovery, account deletion, admin reassignment, or real-money functionality.

## Local development

Requires Node.js 22+ and npm. Package versions are pinned and the lockfile is committed.

```sh
npm ci
cp .env.example .env.local
# Fill .env.local with your TEST Supabase URL, server key, and a random session secret.
npm run dev
```

Open `http://localhost:3000`. Environment secrets stay in `.env.local`, which is ignored by Git. The service-role client lives behind `server-only` imports and is never imported into browser components. Fonts are Fredoka (headings/numbers) and Nunito (body), Google Fonts bundled locally as variable WOFF2 files with system fallbacks. Their open font licenses are included in `public/fonts/`.

## Database and exact arithmetic

Every unit balance and activity amount is `numeric(40,0)`. Application unit arithmetic uses `BigInt`. HTTP input amounts must be **decimal strings**; JSON numbers, exponent notation, decimals, negatives, and zero are rejected. Database functions independently reject non-whole/non-positive values. Snapshot functions cast all amounts to text **inside Postgres before JSON serialization**, so no precision is lost in PostgREST or the Supabase client. Dates, counts, and retry intervals are ordinary numbers, not unit amounts.

- `treasury`: exactly one `id = true` row, starting at `39000000000000000000005`. It also records the original admin's ID.
- `wallets`: unique normalized names, salted bcrypt hashes (cost 12), zero starting balance, admin status, and a palette color. A partial unique index permits at most one admin. A trigger assigns the first admin under a treasury row lock and prevents later identity/admin changes or deletions.
- `activity`: one row per wallet opening, successful release, or send. Release `amount` means units per wallet; the activity text records the recipient count.
- `login_attempts`: a keyed HMAC of IP, start time, and attempt count; never a raw IP or DOB. An atomic upsert permits 10 attempts in a 15-minute window beginning at the first attempt. Expired digests are removed on later login traffic after one day.

RLS is enabled on every table with no browser policies. Explicit grants also remove all table access from `anon`, `authenticated`, and `service_role`. Even the service role has **no direct INSERT, UPDATE, DELETE, or TRUNCATE** permissions; it can execute only the approved RPC functions. Functions pin `search_path` and qualify table names. Database-owner access remains trusted for migrations and the requested test reset.

`release_from_treasury(admin_id, amount)` locks the treasury and all wallets, verifies admin status, checks the total debit, then updates balances and writes activity in one transaction. Registrations acquire the same treasury lock so the recipient count cannot change during a release. `send_units(from_id, to_id, amount)` locks both wallets in UUID order, checks funds, and commits the debit, credit, and activity together. Consistent row order avoids deadlocks between opposing sends and releases. All amounts stay within the original treasury's conserved total; there is no minting RPC.

Server routes derive the actor from a signed HS256 session cookie, never a browser-supplied actor/admin ID. Sessions expire after 7 days and use `httpOnly`, `SameSite=Strict`, and `Secure` in production. DOB input is validated and bcrypt-hashed with a fresh random salt; no plaintext DOB column exists. The stored hash is returned by registration only to the trusted server for comparison; it is excluded from wallet snapshots and responses to the browser. The app does not log request bodies, birthdays, hashes, or provider secrets.

## Production readiness checks

`GET /api/health` returns HTTP 200 only when the session secret is configured and the server can execute the migrated Supabase RPC. It returns HTTP 503 when setup or the database is unavailable. It never creates a wallet, changes balances, or returns credentials, hashes, or wallet data.

After deploying and configuring the three environment variables, run this read-only smoke check:

```sh
npm run check:production -- https://your-wallet.vercel.app
```

It checks the wallet page, database readiness, and that `/api/wallet` rejects unsigned requests. A protected deployment requires access through Vercel before this public smoke check can pass. Keep the initial deployment protected until you have created your own first/admin wallet, then open production to your intended members. Preview deployments must use a separate test database; production service-role credentials belong only in the Production environment.

If Vercel cannot find the repository, open GitHub's installed-app settings and allow the Vercel app to access `nickz872/Hum-ai-N-Coins`. Then connect that repository from the Vercel project's **Settings → Git**. Link-only project creation does not activate Git deployments by itself.

## Verification

```sh
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install --with-deps chromium
npm run test:e2e
```

If Chromium is already installed, use `CHROMIUM_PATH=/path/to/chromium npm run test:e2e`.

Database tests run the actual migration and PL/pgSQL functions in **PGlite (Postgres in WASM)**. Coverage includes large integers, conservation, every-wallet distribution including admin, insufficient treasury/balance with no partial writes, non-admin releases, invalid inputs, a second admin attempt, identity immutability, role permissions, string serialization, login throttling, and reset. PGlite serializes its queries; these tests do not simulate separate production PostgreSQL connections contending for locks. Production lock ordering and isolation are implemented in the functions; test on a separate Supabase project before sharing a public deployment.

Browser tests start the production Next.js server and a local Supabase RPC transport backed by those real PostgreSQL functions. They exercise sign-in and salted hash comparison, secure session cookies, release/send flows, actor authorization, CSRF rejection, numeric-JSON rejection, sign-out, and wrong-DOB errors. Additional UI fixtures check 360px/390px/1440px layouts with 40-digit amounts, dark mode, reduced motion, and member controls. No deployed demo mode or test/reset endpoint is included. Browser-test data is disposable and uses fictitious birthdays.

GitHub Actions runs lint, type checking, database tests, production build, and browser tests on pushes and pull requests. It needs no Supabase secrets; test data lives only in the local test harness.

## Reset/seed a test project

**This permanently deletes all wallets, activity, and login attempts. Use only a disposable test database.** It restores the original treasury and clears the admin assignment, so the next wallet becomes the first admin of the new test run. There is no reset endpoint in the app and no reset permission for the deployed service role.

The phone-friendly option is to open your **test** Supabase project's SQL Editor and run [`supabase/reset.sql`](supabase/reset.sql) as the database owner.

The optional CLI script uses the `pg` development dependency and requires an owner-level database connection string:

```sh
# Set DATABASE_URL privately in your local shell to the TEST project's owner connection string.
npm run db:reset -- --confirm-test-reset
```

Never add `DATABASE_URL` to Git, and do not add it to Vercel; the app does not need owner database access. The script refuses to run without the explicit confirmation flag and never logs connection details. The reset contains a transaction, so the treasury and wallet data reset together.
