# account-management — Notes for Claude Code

Read this before changing anything here. **This file is the source of truth** for how to work in this
repo. It is loaded into every chat, so it holds only rules and traps, one line each. The detail is in
`docs/dev/` (topic files, read when the task touches that topic) and the docs below.
Keep it that way: a new rule or trap = one line here + the detail in its topic file.

### Current versions (open-release model, as traceability-matrix; user, 2026-12-16)
- **Open release: `1.21.2`** (opened 2026-12-16). Every change goes into 1.21.2: `release_notes.json[0]`, a
  `## <title>` entry `(in 1.21.2)` in [`CHANGELOG-v1.md`](docs/changelog/CHANGELOG-v1.md), its row in [`README.md`](docs/changelog/README.md). Everything before 1.21.2 is closed.
- **Every deploy that ends OK opens the next patch automatically** (`tools/open_next_release.py`, run by `deploy.bat`; bumps
  `package.json` too). Never bump the third number by hand; the second number only when the user says.
- **Add a change with `python tools/add_changelog.py --title … --body-file … --summary … [--note "✨ …"]`** — never read the
  changelog to append. No `--note` for internal-only changes. No customer data or account names in a note (sent to the browser).
- **"Document"** = brief → one `Agent` (`model: "sonnet"`) → check: one checklist line per change (what, why, user's words,
  files, docs, validation IDs, note y/n); the agent writes docs/dev, validation (trace `validation/` CMP + `sync_orcanos.py`),
  memory and calls `add_changelog.py`; then compare its "change → files" list with the checklist. Tiny change = inline. No GitBook.

### Where things are

| Read | When |
|---|---|
| [`docs/dev/current-state.md`](docs/dev/current-state.md) | What is verified live vs untested, which migrations are applied, why Orcanos sign-in had never worked, the 2026-08-29 account rename, the Management API route for migrations |
| [`docs/dev/architecture.md`](docs/dev/architecture.md) | What this app is, request flow, `run_dev.bat` / `deploy.bat`, file layout |
| [`docs/dev/auth.md`](docs/dev/auth.md) | Gate, Orcanos sign-in (`orcanos_user_name` / `orcanos_account`), Staff screen, console permissions |
| [`docs/dev/provisioning.md`](docs/dev/provisioning.md) | The resumable provisioning job, retry, the generated bootstrap SQL |
| [`docs/dev/regions.md`](docs/dev/regions.md) | `accounts.region`, the account move NDJSON, the Traceability environment (Fly / AWS) |
| [`docs/dev/behaviours.md`](docs/dev/behaviours.md) | The 15 numbered non-obvious behaviours (B1–B15 below) |
| [`docs/dev/features.md`](docs/dev/features.md) | Credits, credit limits, account type, Security, Presentations + links, Jira licence + the retired trace `/admin` |
| [`README.md`](README.md) | Setup, known deltas from QMS, *Giving someone access*, *Retiring the QMS panel* |
| [`ARCHITECTURE.md`](ARCHITECTURE.md) · [`SCHEMA.md`](SCHEMA.md) · [`SECURITY.md`](SECURITY.md) · [`DEPLOYMENT.md`](DEPLOYMENT.md) · [`TESTING.md`](TESTING.md) | Design in depth · every table / column · gate, encryption, SSRF, audit · Vercel + env vars · test plan + what is verified |
| [`SECURITY_AUDIT_2026-08-29.md`](SECURITY_AUDIT_2026-08-29.md) · [`docs/compliance/`](docs/compliance/ISO27001.md) | Last security review · ISO 27001 + Disaster recovery screens |
| [`INTERNAL_TRACE_MERGE.md`](INTERNAL_TRACE_MERGE.md) | The traceability merge: `lib/trace.ts`, `lib/modules.ts`, `api/accounts/trace/*`, the rename (§6.1) |
| [`docs/platform/`](docs/platform/README.md) | Platform-wide: whole-platform handbook, `PLATFORM_AUTH.md` (read before `lib/session.ts`, `lib/login.ts`, `api/auth/*`), modules, one-LLM proposal, source projects |
| [`scripts/build_index.py`](scripts/build_index.py) | Local AI Projects `INDEX.html` (not part of the app; outputs gitignored) |

---

## What this is (one paragraph)

The Orcanos platform control plane on Vercel (https://accounts.orcanos.ai): tenant accounts (databases,
credentials, status, spend) and the shared security audit trail, against the live master Supabase
`jjiavhexvfahboiodomv`. Extracted from the Accounts panel in Orcanos QMS, which still runs. New areas =
a nav item in `AppShell` + a folder under `src/app/`. Route handlers only: no backend of our own.

## The three things shared with QMS — do not break them

| Shared | If they differ |
|---|---|
| `JWT_SECRET` | Sessions stop working across the two apps (same HS256 JWT, `iss: "orcanos-qms"`). |
| `ENCRYPTION_KEY` | **Stored account secrets can no longer be decrypted.** `src/lib/crypto.ts` uses the same format as QMS `backend/account_keys.py`. Rotate only with QMS `backend/rotate_encryption_key.py`, before the env var changes, for both apps. |
| The master Supabase | Both apps read and write `accounts`, `users`, `auth_methods`, `account_usage_logs`, `security_audit_log`, `account_llm_keys`. |

## Traps — one line each (details in the file named)

**Sign-in and access** ([auth.md](docs/dev/auth.md), [current-state.md](docs/dev/current-state.md))
- Every login failure says `Invalid credentials` on purpose; the real `reason` is only in `security_audit_log`. **Read that table first** when someone can't sign in.
- `QW_Login` is called with the **stored** `orcanos_user_name`, never with what was typed.
- The Orcanos URL box on the login screen is disabled but **still sends** `ORCANOS_LOGIN_URL`. Stop sending it and sign-in falls back to `orcanosdemo` and breaks. The host is pinned by `ORCANOS_LOGIN_HOST_ALLOWLIST`; the tenant is not (SECURITY.md §9.2 B-1).
- Console sign-in methods = master `platform_settings` row `console_auth` (1.18.0). No row = no sign-in methods. Google still needs `https://accounts.orcanos.ai/auth/callback` on that client.
- Full access = Orcanos `Is_admin` at sign-in. Others get the level set on the Staff screen (View ⊂ Change ⊂ Create ⊂ Ask Paul). **No Admin box; don't add one.** New staff get `role='user'`.
- Staff remove = `role='user'`, never a delete (`users` is shared with QMS). Nobody can remove themselves.
- Every new route: `requirePlatformStaff()` / `requireAccess(level)`. Non-staff get **404, not 403**. `role`/`email` are re-read from the DB on every request, never from the JWT. A new screen needs a `SCREEN_ACCESS` entry (`lib/console-access-key.ts`).

**Database and migrations** ([current-state.md](docs/dev/current-state.md), [SCHEMA.md](SCHEMA.md))
- Migrations go through the Management API `database/query` route **with curl**. Python `urllib` gets Cloudflare 403 `1010`, which looks like a bad token but isn't.
- `sql/004_account_name_unique.sql` is **not applied** yet. Read its header first.
- `account_name` is a text key with **no FK** in five tables. Renaming an account is a multi-table transaction. `security_audit_log` is never rewritten.
- `accounts` has five NOT NULL columns with no default (B14). `tsc` and `build` cannot catch a missing one, so test a new insert against the live table.
- PITR is off everywhere. The DR screen showing *At risk* is correct. orca60 is `eu` in master but its Supabase project is in us-east-1 (open decision).

**Provisioning** ([provisioning.md](docs/dev/provisioning.md))
- A resumable job (`creating_project → … → done`), advanced one tick per poll. **Don't restore the streaming endpoint.**
- A failed job is **resumed, never restarted**. A second Create bills a second project.
- **Never open a direct `pg` connection to `db.<ref>.supabase.co`.** It has an IPv6 address only and Vercel is IPv4-only. Use the Management API.
- `sql/bootstrap_new_account.sql` is **generated from orca60**. Never edit it by hand; run `scripts/snapshot-bootstrap.mjs`.
- The service key goes into **both** `db_password_encrypted` and `vector_db_password_encrypted`.

**Regions and the Traceability environment** ([regions.md](docs/dev/regions.md))
- A wrong region **gives no error anywhere**. There is no fallback between regions. `region` cannot be changed (PATCH → 400). `parseRegion` refuses a bad value; `coerceRegion` defaults it to `us`.
- `POST /api/accounts/move`: once started, it streams NDJSON. **`res.ok` is not the verdict**; the last `done`/`failed` line is. If no last line arrives, don't re-run it blindly.
- Never copy the US Ask Paul / Anthropic secrets to the EU app: that sends EU data to the US.
- One active Traceability environment for everyone (`trace_environments`). No fallback between environments. `traceRegions()` / `traceConfigured()` are **async**, so always `await` them.
- A 401 from AWS *Test connection* is an AWS-side `ADMIN_PASSWORD` mismatch, not this app's.

**Accounts behaviour** ([behaviours.md](docs/dev/behaviours.md), numbers = B-numbers there)
- B1 blank password = keep the stored one · B2 a vector key saves only after its test passes · B3 `{success:null}` is neutral, not a failure
- B4/no ciphertext to the browser: an explicit column list with zero `*_encrypted` columns · B5 test-login with a stored password uses the stored URL; SSRF guard on
- B6 static `test-connection` / `provision` routes beside `[id]` · B7 OAuth `state` mismatch = hard fail
- B8 *Delete this account…* (`POST /api/accounts/delete`) deletes **everything** and deletes `accounts` last; nothing can be recovered
- B9 a Vercel env change needs a **redeploy afterwards** · B10 `TRACE_API_URL` + `TRACE_ADMIN_PASSWORD` change together
- B11 Ask Paul is a licence, not a switch, and cannot be turned on without a database (four places) · B12 the trace `account_access` row makes a tenant exist; tenant = `traceTenantForAccount()` everywhere
- B13 the login message gives no detail on purpose · B15 regulatory defaults must match Ask Paul's `REGULATORY_MODULE_DEFAULTS`; new accounts get `NEW_ACCOUNT_REGULATORY`

**Feature settings** ([features.md](docs/dev/features.md))
- Credits / credit-limit defaults are in **three** places (here, Ask Paul, traceability). Change them together. Limits and account type are keyed on the **tenant** (`kindKeyOf`), not the uuid.
- No Jira secrets here, ever. The decks are not public: links are always on the **US** instance.
- The deck-link *E-mail* window **draws the e-mail itself** (`DeckLinks.tsx`, copy of trace `deck_links._link_email`). Change the e-mail text in both, or the preview lies.
- Link e-mails go out through **traceability's** SMTP (this app has no mail). Local dev: `.env.local` `TRACE_ADMIN_PASSWORD` = the local trace's `ADMIN_PASSWORD`; the production one exists only in Vercel / Fly (features.md). An empty Presentations screen locally = the local trace's empty SQLite, not an error.

**Known delta from QMS:** SQL Server tests use `mssql`/tedious. A customer firewall that only allows Cloud Run IPs will refuse Vercel (README → *Known deltas*).

---

## Conventions

- **Colours are tokens** in `src/app/globals.css` (purple `#5C35A8`, orange `#F5A623`, sidebar `#EAE5F5`, Inter). No hex in components; the `ui-ux` skill is the reference.
- `.acl-*` class names come from QMS `AccountsList.css`. Keep them while both exist.
- **No UI library.** Plain CSS. **Errors are shown**, never swallowed.
- `normalizeOrcanosUrl` lives in client-safe `lib/orcanos-url.ts`. Nothing that touches `node:crypto` or a service key may be imported by a client component.
- `run_dev.bat` / `deploy.bat` (Windows). `deploy.bat` asks nothing; running it **is** the approval.

## What NOT to do

- No `NEXT_PUBLIC_` variable for anything in `.env.example`; all of it is privileged.
- Don't import `lib/orcanos.ts`, `lib/crypto.ts`, `lib/supabase.ts`, `lib/session.ts` or `lib/provisioning.ts` from a `'use client'` component.
- Don't return a `*_encrypted` column to the browser.
- Don't change `JWT_SECRET` or `ENCRYPTION_KEY` independently of QMS.
- Don't turn the 404s in `requirePlatformStaff` into 403s.
- Don't restore the streaming create endpoint.
- Don't remove the QMS Accounts panel until README → *Retiring the QMS panel* is done.
- Don't `git push` without being asked — a push to `main` deploys to production.

## Testing

Full plan: [TESTING.md](TESTING.md). Mostly sign-in and reads have been checked against master; most writes haven't. **Encryption-key check first:** open an existing account and run *Test Orcanos DB* before saving anything.

1. `npx tsc --noEmit`, `npx next build` and `npm test` (node:test, `tests/*.test.mjs`)
2. Sign in and out
3. List loads with correct totals
4. Open an account; all three connection tests behave
5. Save a non-secret change
6. `GET /api/accounts` signed out → **404**
7. `/audit` shows the events from 2 and 5
