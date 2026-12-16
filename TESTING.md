# account-management — Testing

There is no automated test suite. This app was extracted from a working QMS
panel and its correctness argument is **differential**: for every screen, the
same account must produce the same answer here as it does in the QMS Accounts
panel, which is still live against the same production data.

That makes the manual plan below the actual gate, and §1 an honest record of what
has and has not been exercised.

---

## 1. What has actually been verified

**Traceability environment switch (1.13.0–1.13.1), 2026-11-18:** `tsc` + `next build` clean;
resolution logic run with `tsx` (Fly falls back to `TRACE_*` env vars, AWS never does, bad URLs
refused). The Environment screen was used live by the user: *Test connection* against
`stage.orcanos.com` first returned HTML (wrong path → fixed to `/traceability`), then 401 from
hub/stage — confirmed by direct `curl` to be the AWS deployments' `ADMIN_PASSWORD`, not the console
(the local trace on :8010 accepts the same value). **Not yet verified:** a green test against any
AWS host, an actual switch, and the accounts list served from AWS.

**Presentation link by e-mail (1.20.0–1.20.1), 2026-12-16:** `tsc` + `next build` clean; traceability
`test_send_link_by_email` passes (route rules, Reply-To / Cc, escaping, 409 / 422 / 503). The e-mail layout was sent once
through the local trace `mailer` to the user's own inbox and rendered as a preview. **Not yet verified:** the *E-mail*
button against a deployed traceability 6.2.6 (until then the route 404s → 501 "deploy traceability-matrix first").

Last updated: 2026-08-30.

**Verified in production (https://accounts.orcanos.ai) — 2026-08-30:**

| Check | Evidence |
|---|---|
| **Orcanos sign-in, end to end** | `security_audit_log` row at `2026-08-30T01:43:32Z` — `login_succeeded`, `actor_email zoharp@orcanos.com`, `method: "orcanos"`, `virtual_dir: "orcanos"`, `client_supplied_url: true`. The full chain ran: `QW_Login` → `Is_admin` → tenant check → `linkOrcanosAccount()` → `isPlatformStaff()` → cookie. |
| `linkOrcanosAccount()` binds on first success | `users.id=1` went from `orcanos_account = null` to `'orcanos'`, once, and later logins compare against it. |
| The audit trail actually records | Fourteen real events, success and failure, with distinguishing `reason` values. It is no longer empty. |
| Accounts list renders live | Three accounts with spend totals, and module licences fetched from the Fly traceability instance. |
| Module licence source switchover | `TRACE_API_URL` moved from `http://127.0.0.1:8010` to `https://traceability-matrix.fly.dev`; the warning banner cleared. |

⚠️ **Two prerequisites had to be fixed before any of this passed**, and both are the kind that
recur — see CLAUDE.md *Why Orcanos sign-in had never worked*: the `users` row carried another
person's `orcanos_user_name`, and the tenant this admin belongs to (`orcanos`) is **not**
`PLATFORM_ACCOUNT` (`orcanosdemo`). The second is only survivable because 0.2.7 made the sign-in
URL client-supplied.

**Still true after all of the above:** nothing that *writes* has been exercised. Account detail,
saving a credential, provisioning, billing and delete remain untested.

---


**Verified — automated:**

| Check | Result |
|---|---|
| `npm run typecheck` (`tsc --noEmit`) | Clean |
| `npm test` — `tests/country.test.mjs` (1.21.0; VER-925.1) | 3 / 3 pass 2026-12-16: codes → sorted country names, duplicates dropped, junk / nothing → empty ("—"). Trace side: `test_countries_per_link_and_per_viewer` pass |
| `npm test` — `tests/console-access.test.mjs` (1.20.3; VER-924.1) | 6 / 6 pass 2026-12-16: screen levels, every page guard, the level of every route behind the opened screens, Staff / Credits / Environment / delete / move still Admin |
| `next build` production build | Clean (`.next/` present, all routes compiled) |
| Dev server boots on port 3100 | Ready in ~1.5s |
| `GET /login` | 200 |
| `GET /` unauthenticated | 307 redirect |
| `GET /api/auth/config` | ✅ 2026-12-12 (1.18.0, `next start`): 200, `account_name: account-management`, Google (client id with `.com`) + local, read from `platform_settings.console_auth` |
| **Google sign-in, local** | ✅ 2026-12-12 16:29Z: `login_succeeded`, `method: google`, account `account-management`, `zoharp@orcanos.com`, access `admin` — after `https://accounts.orcanos.ai/auth/callback` was added to the Google client (it already had `localhost:3100`). ⬜ Not yet on production; ⬜ Orcanos sign-in not yet re-run on the 1.18.0 code |
| `GET /api/accounts` unauthenticated | **404**, not 403 — the gate behaves |

**Verified — data preconditions:**

- `zoharp@orcanos.com` exists in the master `users` table with `role='admin'`.
  As of 2026-08-29 it also has `orcanos_user_name='rami.azulay'` set (test data
  — a real Orcanos identity on the `orcanosdemo` tenant, borrowed for this test,
  not actually zoharp's own Orcanos username).
- *(Historical — since 1.18.0 the console reads `platform_settings.console_auth`, not `auth_methods`.)*
- Two `auth_methods` rows exist, for accounts `orcanosdemo` and `orca60`.
  `PLATFORM_ACCOUNT` must be **`orcanosdemo`**, not the `.env.example` default of
  `orcanos`. (Both rows were renamed on 2026-08-29 with their accounts — see
  CLAUDE.md → *Current state*. The row count was one, for `demo`, when §1 was
  first written; the second row was found during the rename's impact check.)
- `sql/002_orcanos_identity.sql` applied to master 2026-08-29 — `orcanos_user_name`
  / `orcanos_account` exist on `users` now.
- The `orcanosdemo` account's `orcanos_api_url` is
  `https://app.orcanos.com/orcanosdemo/api/V2/Json` — confirmed live. The tenant
  pin was originally coded wrong (compared `Virtual_dir` against `PLATFORM_ACCOUNT`
  = `demo` directly, which would never match `orcanosdemo`); fixed to parse the
  tenant segment out of this URL instead (`orcanosVirtualDirFromUrl()`). **Not
  re-verified against a live `QW_Login` response since the fix.** Note the
  rename makes the two strings coincide *today* — that is a coincidence of data,
  not a reason to reintroduce the direct comparison.

**NOT yet verified — everything that matters most:**

| Not done | Why it matters |
|---|---|
| ~~A completed Orcanos sign-in~~ | **Done 2026-08-30** — see the production table above. |
| ~~Orcanos sign-in against a real tenant~~ | **Done 2026-08-30.** Note the `Virtual_dir === PLATFORM_ACCOUNT` assumption recorded here was **wrong**, and is gone: this admin signs in against tenant `orcanos` while `PLATFORM_ACCOUNT` is `orcanosdemo`. |
| Account **detail** rendered while authenticated | The list renders; opening an account, and every connection test on it, is still unexercised. |
| Any differential comparison against the QMS panel | This is the correctness argument, and none of it has been run. |
| Any connection test against a real account | Vector DB, SQL Server and Orcanos REST all unexercised. |
| ~~A provisioning run~~ | **Done 2026-10-14** via the Ask Paul tab (1.4.1) for pcure, EU: job reached `done`, `askpaul-pcure` (`eqpjdpshfltlqtxxskgk`) is `ACTIVE_HEALTHY` in eu-central-1, the master row has `vector_db_host` set, and `readServiceKey()` therefore read a live api-keys response. Still not run: the Create account modal's path, and a resume of a failed job. |
| `sql/001_account_provisioning.sql` applied | Not applied to the master DB. Account creation will fail until it is. |
| Deployment to Vercel | Never deployed. Every Vercel-specific claim (function limits, `mssql` reachability) is reasoning, not observation. |
| **0.3.2 and 0.3.3, all of it** | Deployed 2026-08-31, verified by nothing but `tsc` and `next build`. Both releases change **write** paths — the Ask Paul database rule on four surfaces, and the traceability allowlist row on the module pill and both create paths. §5a is the plan; none of it has been run. The allowlist steps write to the live Fly instance. |

Treat §1 as the honest status. Update it when items move.

## 2. Prerequisites

- `.env.local` filled in — see [DEPLOYMENT.md §1](DEPLOYMENT.md#1-environment).
  Master `platform_settings` must hold the `console_auth` row (1.18.0); `PLATFORM_ACCOUNT` is no longer read.
- `sql/001_account_provisioning.sql` applied to the master Supabase, for §6 only.
- `sql/002_orcanos_identity.sql` applied, and at least one `users` row given an
  `orcanos_user_name` by hand, for local sign-in to have a subject.
- `http://localhost:3100/auth/callback` registered on the OAuth client, for
  OAuth sign-in only.
- The QMS app available side by side, for the differential steps.

⚠️ There is **no staging database**. Local development, previews and production
all point at the same master Supabase and the same real tenant accounts. Steps
that write (§4 step 2, §5, §6) change production data. Do §6 with a deliberately
disposable account name and clean up afterwards.

## 3. Access control

The gate is the highest-value thing to test, because it is the only line of
defence — all master-DB access uses the service key, so there is no RLS behind it.

1. Signed out, `GET /api/accounts` → **404**. Not 403, not 401.
2. Same for `/api/accounts/:id`, `/api/audit-log`,
   `/api/accounts/:id/usage-logs`.
3. Sign in as an `@orcanos.com` user with `role='user'` → refused **at sign-in**,
   with `login_denied` in the audit log. Not refused after landing on a page.
4. Sign in with a valid non-`@orcanos.com` identity → refused at sign-in.
5. An identity with no `users` row at all → refused, `login_failed` with reason
   `no_such_user`. No `users` row is created.
6. While signed in as an admin, set that user's `role` to `user` directly in the
   database and reload → access is refused immediately, without signing out.
   This proves `role` is read from the DB, not from the JWT.
7. `/accounts` signed out redirects to `/login`; sign out returns to `/login`.
8. **Google sign-in (1.17.2 / 1.18.0)** — (a) a staff row whose email differs only in case from the
   Google address → signs in; (b) an Orcanos admin added with `role='user'` signs in with Orcanos, then
   with Google → still full access (`access: admin`), and `console_admin:<id>` keeps `orcanos_admin: true`;
   (c) a Google account not on the Staff list → `login_failed` `no_such_user`, no row created;
   (d) delete the `console_auth` row on a copy → `GET /api/auth/config` 404, login screen offers nothing.
9. **Staff page (1.9.0)** — ✅ verified 2026-10-23 against live master, locally (dev server, minted
   session): `GET /api/staff` signed out → 404; non-staff email → 400; a username already on another row
   → 409; add → change username → remove (row demoted to `role='user'`, not deleted); removing yourself →
   400; an id off the staff domain → 404. Test row deleted afterwards. ⬜ Still to do on production: add
   a real person and have them sign in.
10. **Limited staff screens (1.19.0)** — automated at source level by `npm test` (VER-924.1). ⬜ Not yet
   done in a browser: sign in as a View person → menu shows the ten screens, not Staff / Credits /
   Environment; `/staff` typed in → back to Accounts; `GET /api/staff` → 404; Notices shows no *New notice*,
   `POST /api/notices` → 403; a presentation link can be made. Then a Change person → *New notice* shown.

## 4. Differential — accounts list and detail

For at least two accounts, one with an Orcanos DB configured and one without:

1. **List:** name, active state, created date, lifetime cost and token totals all
   match the QMS panel.
2. **Toggle** an account's status, reload — it stuck. Toggle it back.
3. **Detail:** every field matches QMS — Orcanos SQL Server host/db/user, Orcanos
   REST URL and username, vector DB type/host, LLM key status.
4. **No ciphertext in the response.** Open devtools and confirm the
   `GET /api/accounts/:id` payload contains no `*_encrypted` field.
5. **Connection tests:** run all three and compare each result with QMS for the
   same account. An account with nothing configured must render a neutral
   "nothing to test" note, not a failure.
6. ⚠️ **The SQL Server test is the one that can legitimately differ** — see
   [DEPLOYMENT.md §9](DEPLOYMENT.md#9-before-retiring-the-qms-accounts-panel).
   A difference here is an infrastructure finding, not necessarily a bug.

## 5. Editing and secret handling

1. Edit a non-secret field, save, reload — it persisted.
2. **Leave a password field blank and save.** The stored credential must survive.
   Re-run that connection test to prove it.
3. Enter a new vector key **without testing it** → Save must refuse.
4. Test the key green, then edit any vector field → the cached green result is
   cleared and Save refuses again. (Otherwise a tick from the previous value
   would authorise a different one.)
5. Enter a deliberately wrong password, test → a clear failure, not a silent one.

## 5a. Module licences and the traceability allowlist

Since **1.2.0** the module switches are not in the row: the Modules cell shows
only licensed modules plus an `n/N ▾` count, and clicking it opens a popover
with one switch per module. A switch that cannot be written is disabled with
its reason as text under it; the "also adds the tenant to the allowlist" note
is shown the same way. "Pill" and "click" below mean that switch. Also check:
the popover stays open across several toggles (the table no longer blanks to
*Loading…* on a refresh) and closes on outside click, Escape, scroll or resize.

Added for **0.3.3**, which made the module pill able to *create* an
`account_access` row rather than only edit one. Everything here writes to the
**live Fly instance** — there is no staging traceability either. Use a
disposable tenant name for the create steps and delete it from the trace
`/admin` page afterwards.

Read the dash correctly before starting: `–` is *no allowlist row for this
tenant*, which means it cannot sign in to traceability at all. It is not "off".

1. **A tenant with no row is licensable.** Pick (or create) an account whose
   tenant is absent from the trace allowlist — Traceability and Training show
   `–`. Hover: the tooltip must warn that the click also **adds the tenant to
   the allowlist**. Click Traceability.
2. Reload, then check the row on the trace `/admin` page: `allow_access=1`,
   `allow_trace=1`, and **`allow_training=0` and `allow_ask_paul=0`** — a new
   row is licensed for nothing but the module that created it. If either reads
   as licensed, `newTraceAccountRow()` wrote a sparse row and the absent-column
   fail-open has licensed everything.
3. **Ask Paul does not create the row.** On another tenant with no row, click
   Ask Paul → refused, naming Traceability or Training as the fix. No row is
   created (check `/admin`).
4. **No URL → keyed on the name, listed ONCE** (changed in 1.3.1). Create an
   account with no Orcanos API URL and one module ticked. The list must show
   **one** row for it, carrying that module — not a no-modules master row plus
   a second row with the licence (the pre-1.3.1 bug, which reads like create
   running twice). `/audit` shows a single `account_created` with
   `tenant_from: account_name`. Its module switches are clickable. (The old
   step — pills disabled with *"No Orcanos tenant on this account"* — only
   applies now to an account with a blank name, which create refuses.)
5. **Creation always writes the row.** Create an account with **every module
   unticked**. A row must appear on the trace `/admin` page with all three
   module columns 0. Before 0.3.3 no row was written at all.
6. **The tenant the licence is keyed on is shown, and the guess is flagged.** In
   the create form, type a name and leave the Orcanos API URL empty → the hint
   under Modules names the tenant and says it was guessed from the account name,
   warning-styled. Fill in an Orcanos API URL whose tenant segment **differs**
   from the name → the hint switches to that segment and drops the warning. The
   row that gets created must be keyed on whichever one the hint named.
7. **The last module still cannot be removed.** On a tenant licensed for
   Traceability only, click Traceability → refused (`would be left with no
   module`). Ask Paul does not count as one.
8. **Audit.** `/audit` shows `account_module_changed` for each step, and the one
   from step 1 carries `created_allowlist_entry: true`. The `account_created`
   event from step 5 carries `tenant` and `tenant_from`.

## 6. Provisioning, end to end

Requires the migration. Use a disposable account name.

1. Create an account, watch the progress log. States advance
   `creating_project → waiting_healthy → fetching_keys → running_schema →
   saving_account → done`.
2. **This is the first live exercise of `readServiceKey()`.** If it fails at
   `fetching_keys`, capture the raw Management API response and tighten the
   parser against it.
3. Confirm the Supabase project exists, the bootstrap schema applied, and the
   `accounts` row is correct — including that the service key landed in **both**
   `db_password_encrypted` and `vector_db_password_encrypted`.
4. Confirm the finished job row has `db_password_encrypted`,
   `service_key_encrypted` and `payload` all **null**.
5. Run the orphan query from [SCHEMA.md §3](SCHEMA.md#3-account_provisioning) —
   no orphans.
6. **Resumability:** start a second job and close the browser during
   `waiting_healthy`. Reopen and poll — it continues from the persisted state.
7. Delete the test account. The warning that the Supabase project is **not**
   de-provisioned must be shown. Then de-provision it by hand and delete the
   `account_provisioning` row.

## 7. Audit trail

Every state-changing step above should appear in `/audit`:

`login_succeeded` · `login_failed` · `login_denied` · `logout` ·
`account_provisioning_started` · `account_created` ·
`account_provisioning_failed` · `account_updated` · `account_deleted`

Check that QMS-written events appear in the same list — the trail is shared and
must read as continuous.

Note that audit writes are best-effort: a failure logs to the server console and
does not break the request. A missing event is worth investigating but is not
proof the action did not happen.

## 8. Regression checklist for any change

- `npm run typecheck` clean.
- `npm run build` clean — `deploy.bat` gates on both before it will push.
- Any new route handler: §3 step 1 against it, and confirm 404 rather than 403.
- Any new column returned to the browser: confirm it is not `*_encrypted`.
- Any change to `lib/crypto.ts`: a value written by QMS must still decrypt here,
  and vice versa. This is the one change that can silently break the other app.
- Any change to the `ProvisionState` union: update
  `sql/001_account_provisioning.sql`'s comment and the table in
  [ARCHITECTURE.md §6](ARCHITECTURE.md#6-provisioning--the-one-significant-design-change).

## 9. If a test suite is ever added

A suite exists since 1.20.3: `npm test` runs `tests/*.test.mjs` with `node:test` (no framework; Node 24 imports
the `.ts` sources directly, so only dependency-free modules can be imported — check others by reading source).
The first file covers console access (item 2 below, at source level). The rest of this list is still open.

The three things worth automating first, in order of value per effort:

1. **`lib/crypto.ts` round-trip against Python-produced fixtures.** A handful of
   ciphertexts generated by `backend/account_keys.py`, checked in, decrypted in a
   unit test. This is the highest-consequence compatibility surface and the
   easiest to test.
2. **`requirePlatformStaff()` behaviour** — 404 for anonymous, non-admin, and
   wrong-domain callers. Pure logic, no network.
3. **The provisioning state machine**, with the Management API and `pg` stubbed.
   `tickProvisioning()` is a pure step function over a persisted row, which makes
   it unusually testable.

`isSafeExternalUrl()` and `parseOdbc()` are also pure and worth a table-driven
test each.
