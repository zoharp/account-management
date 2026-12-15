# account-management — Notes for Claude Code

Read this before changing anything here. **This file is the source of truth** for
how to work in this repo; the other docs go deeper on one topic each.

### Current versions (update after every bump)
- **App:** `1.19.0`

Release history is **not** kept in this file — it is
[`docs/changelog/CHANGELOG-v1.md`](docs/changelog/CHANGELOG-v1.md) (long form; v0.x in `CHANGELOG-v0.md`) and
[`release_notes.json`](release_notes.json) (the short list the app's own release-notes modal
shows, reachable from the version in the sidebar footer). CLAUDE.md is loaded into every session
and capped at 150,000 chars, so it carries the current version and the traps — nothing historical.

**After every shippable change:** bump `package.json` and the block above, prepend an entry to
`release_notes.json`, prepend the long form to `CHANGELOG-v1.md`, and add its row to
[`docs/changelog/README.md`](docs/changelog/README.md). Never put customer data or account names
in `release_notes.json` — it ships to the browser verbatim.

### Docs map

| File | What it is | Read it when |
|---|---|---|
| `CLAUDE.md` | **This file** — architecture summary, the traps, conventions, what not to do | Always, first |
| [`README.md`](README.md) | Human-facing: what it is, setup, scripts, known deltas from QMS | Setting it up |
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | The design in depth — request lifecycle, module map, the provisioning state machine, why each decision | Changing how something works |
| [`SCHEMA.md`](SCHEMA.md) | Every table and column touched, with DDL and ownership | Touching the database |
| [`SECURITY.md`](SECURITY.md) | The gate, encryption contract, SSRF, response headers, audit trail, config risks | Touching auth, secrets or an outbound call |
| [`SECURITY_AUDIT_2026-08-29.md`](SECURITY_AUDIT_2026-08-29.md) | The last full security review — findings with evidence, what was verified sound, what is still open | Before shipping auth or secret-handling work; when asked what the security posture is |
| [`docs/compliance/ISO27001.md`](docs/compliance/ISO27001.md) | This app's Annex A mapping, open gaps, evidence pack; how the ISO 27001 screen and `iso27001_controls` work | Asked about compliance posture; touching `/iso27001` or `api/iso27001/*` |
| [`docs/compliance/DISASTER_RECOVERY.md`](docs/compliance/DISASTER_RECOVERY.md) | Asset inventory, **verified** backup posture, RPO/RTO, runbooks per failure, key escrow, drill log; how the DR screen decides its verdicts | Something is lost or corrupted; touching `/disaster-recovery` or `lib/backups.ts` |
| [`DEPLOYMENT.md`](DEPLOYMENT.md) | Vercel setup, env vars, OAuth redirect URIs, rollback, retiring the QMS panel | Deploying |
| [`TESTING.md`](TESTING.md) | The manual test plan, and what has genuinely been verified | Before and after any change |
| [`INTERNAL_TRACE_MERGE.md`](INTERNAL_TRACE_MERGE.md) | **Internal.** The traceability-matrix merge — decisions taken, what is built, every known gap and risk | Touching the merged list, `lib/trace.ts`, `lib/modules.ts` or `api/accounts/trace/*` |
| [`scripts/build_index.py`](scripts/build_index.py) | **Local AI Projects index** (2026-11-15, not part of the app). Builds `INDEX.html` — links to account-management, Traceability, Ask Paul, Claude skills, decks, main docs, policies — and renders every linked MD / JSON / code file / folder as a readable page in `index_pages/` (`scripts/index_render.py`: Markdown + TOC, foldable JSON, coloured code, folder lists; Home / Back / Forward / Up + Open in VS Code on each page). Links are followed 3 clicks deep (code 1), cap 4000 pages. Skills are read live; everything else is the `SECTIONS` list. Both outputs are gitignored (PC paths) — re-run after docs change (~40 s) | Adding a link to the index, or it shows a struck-through (missing) file |
| [`docs/platform/`](docs/platform/README.md) | **Platform-wide, wider than this app.** [`ORCANOS_AI_INFRASTRUCTURE.md`](docs/platform/ORCANOS_AI_INFRASTRUCTURE.md) — the whole-platform handbook: apps, environments, tenancy, auth, Ask Paul's RAG, caching, cost, LLMs, security, ISO 27001, how we work with Claude Code, skills, CI/CD, IIS, the AWS decision; [`PLATFORM_AUTH.md`](docs/platform/PLATFORM_AUTH.md) — how auth works across all five projects and where it is going; [`PLATFORM_MODULES_PROPOSAL.md`](docs/platform/PLATFORM_MODULES_PROPOSAL.md) — the module portal and per-module licensing; [`PLATFORM_ONE_LLM_PROPOSAL.md`](docs/platform/PLATFORM_ONE_LLM_PROPOSAL.md) — **proposal**, one chat LLM per account shared by Traceability and Ask Paul, with the `engine` → `(provider, model)` map and why the embedding model stays out of it; [`SOURCE_PROJECTS.md`](docs/platform/SOURCE_PROJECTS.md) — what the four source projects are | `PLATFORM_AUTH.md` before touching `lib/session.ts`, `lib/login.ts` or `api/auth/*`; the others for consolidation questions |

---

## Current state — read this before anything else

The app runs against the live master Supabase (`jjiavhexvfahboiodomv`) at
**https://accounts.orcanos.ai**. **Both sign-in methods and the accounts list are now verified;
everything that writes is not.** Full record in [TESTING.md](TESTING.md).

| | |
|---|---|
| ✅ Verified | Dev server on :3100, `GET /api/auth/config`, **Google sign-in — locally on 1.18.0, 2026-12-12** (settings from `platform_settings.console_auth`); ⬜ production after deploy |
| ✅ **Verified 2026-08-30 — Orcanos sign-in, end to end at last.** `login_succeeded` at `01:43:32Z`, `method: "orcanos"`, for `zoharp@orcanos.com`. The whole gate ran: `QW_Login`, `Is_admin`, the tenant check, `linkOrcanosAccount()` (that row's `orcanos_account` is now `orcanos`) and `completeLogin()`. Two things had to be fixed first — see *Why it had never worked* below. |
| ✅ Verified 2026-08-30 | **Module licences against the live traceability instance** — `TRACE_API_URL` now points at Fly, not localhost. |
| ✅ Applied 2026-08-29 | **All three migrations are now in master**, via the Supabase Management API (`database/query`) rather than the SQL editor — same effect: `sql/002_orcanos_identity.sql`, `Orcanos QMS/design/sql/009_security_audit_log.sql`, `sql/001_account_provisioning.sql` |
| ⬜ Untested | **Audit log.** The table now exists and `GET` answers 200 — but it starts **empty**, and nothing retroactive is recoverable. No event either app produced before 2026-08-29 was ever recorded. |
| ✅ Verified 2026-10-14 | **Provisioning, end to end, in the EU.** pcure (traceability-only) got its Ask Paul database from the Ask Paul tab's *Create Ask Paul database* (1.4.1): job `done`, account `389b1ec7-…` (`region='eu'`, active), project `askpaul-pcure` = `eqpjdpshfltlqtxxskgk` in eu-central-1. The **Create account** form's own path is still unexercised. |
| ⬜ Untested | Account detail, connection tests, billing, sign-out. The **accounts list** now renders live, with module licences from Fly. |

### Why Orcanos sign-in had never worked (2026-08-30)

Both causes returned the same `Invalid credentials`, which is deliberate — every failure path in
`api/auth/local/login` answers identically so the route cannot be used to enumerate users. **The
real reason only ever reaches `security_audit_log`.** When someone reports a login problem, read
that table first; the screen cannot tell you anything.

**Giving someone access, and the `reason` → fix table:** [README.md → Giving someone access](README.md#giving-someone-access).
A new person needs an Orcanos admin user *and* a hand-inserted master `users` row with the right
`orcanos_user_name` — being an Orcanos admin alone gives `Invalid credentials` (`no_such_user`).

⚠️ **Google sign-in was broken in production (found 2026-09-28)** — the client id lacked `.com`.
Fixed in the new `console_auth` row (1.18.0, 2026-12-12). **Still needed:**
`https://accounts.orcanos.ai/auth/callback` on that Google client's redirect URIs, else
`redirect_uri_mismatch`. Google sign-in finds the person by `users.email` (case-insensitive since
1.17.2) and keeps the Orcanos `Is_admin` answer from their last Orcanos sign-in.

1. **The identity was someone else's.** `users.id=1` (`zoharp@orcanos.com`) carried
   `orcanos_user_name='rami.azulay'` — test data this file had warned about since 0.2.0. The route
   calls `QW_Login` with the **stored** username, never with what was typed, so every password was
   being checked as Rami's and Orcanos rejected it (`reason: orcanos_rejected`,
   `"Incorrect credentials. Try Using SSO"`). Now `zohar.peretz`.
2. **The tenant was pinned to the wrong one.** `PLATFORM_ACCOUNT` is `orcanosdemo`, but this person
   is an Orcanos admin in tenant **`orcanos`**. Under the pre-0.2.7 design the login would have been
   refused as `wrong_orcanos_tenant` no matter how correct the password was. The successful event
   records `client_supplied_url: true` and `virtual_dir: "orcanos"` — i.e. **the free-text URL box
   added in 0.2.7 is what made this sign-in possible at all**, and the host allowlist added in
   0.2.8 is what keeps that safe. Worth knowing before anyone proposes re-pinning the tenant.
   ⚠️ **0.3.4 disabled that box, but it still sends its value** (`ORCANOS_LOGIN_URL` via
   `/api/auth/config`). Stop sending it and the route falls through to the platform account's own
   `orcanos_api_url` — `orcanosdemo` — and this sign-in breaks again. The URL is still
   client-supplied to the route; a disabled input is not a boundary.

✅ **`sql/005_iso27001_controls.sql` applied 2026-09-16** (93 `orcanos-qms` rows verified).

✅ **`sql/006_iso27001_history.sql` (0.9.0) applied 2026-09-16** — verified: one `orcanos-qms`
seed run (2026-09-15, 93 snapshot rows), zero notes. A save on the ISO 27001 screen writes
`iso27001_control_notes` first, so a master restored to before this date breaks every save.

⚠️ **orca60 is `region='eu'` but its Supabase project `askpaul-orca60` is in us-east-1**
(verified 2026-09-16). A region move changes the traceability row, not the Supabase project. Open
decision, recorded in [DISASTER_RECOVERY.md §3.3](docs/compliance/DISASTER_RECOVERY.md#33-finding-orca60-is-eu-in-master-its-database-is-in-the-us).

⚠️ **PITR is off on every Supabase project, including master** — daily backups only, never
restored. The DR screen showing everything *At risk* is correct, not a bug.

⚠️ **Another migration is outstanding: `sql/004_account_name_unique.sql`** (0.6.1) — the unique index
on `lower(account_name)`. Until it is applied, duplicate account names are refused by the app but
not by the database, and the provisioning path's check-then-insert gap stays open (SCHEMA.md §2).
It **raises rather than half-applies** if master already holds duplicates, naming them; that is a
hand-run merge across five FK-less tables, so read the migration's header before running it.

**The other four are applied.** The first three were applied on 2026-08-29;
`sql/003_account_region.sql` on **2026-09-10** — `accounts.region` is live, `text not null default
'us'`, CHECK-constrained to `('us','eu')`, and all four existing accounts (`meesh`, `orca60`,
`Orcanos`, `orcanosdemo`) read `us`, which is where their data actually is. None can go through
PostgREST, so the route used was the Management API:

⚠️ **Call it with `curl`, not Python `urllib`.** Cloudflare in front of `api.supabase.com` answers
**403 `error code: 1010`** to urllib's default User-Agent. That is a bot rule, not a permissions
problem — the same token works immediately from curl. It reads exactly like a revoked or
insufficiently-scoped token, which is a wrong and expensive first diagnosis.

```
POST https://api.supabase.com/v1/projects/jjiavhexvfahboiodomv/database/query
Authorization: Bearer $SUPABASE_ORG_ACCESS_TOKEN     body: {"query": "<the .sql file>"}
```

All three are `create table if not exists` / `add column if not exists`, so re-running one is a
no-op. Use the same route for the next one rather than hand-editing in the SQL editor — it leaves
the file as the single source of what was run.

**`lib/audit.ts` already checks `res.ok`** (contrary to an earlier note in this file) — a non-2xx
audit write logs to the server console instead of being silently discarded. Still non-blocking by
design.

**Settled 2026-08-29 — accounts were renamed to match their Orcanos tenant, and `PLATFORM_ACCOUNT`
is now `orcanosdemo`.** The two master accounts whose `account_name` differed from the tenant
segment in their own `orcanos_api_url` were renamed to match it, so label and tenant are now one
string:

| id | was | now | tenant segment |
|---|---|---|---|
| `8ecbef88-c056-47da-86a7-ed61ce19213e` | `demo` | **`orcanosdemo`** | `orcanosdemo` |
| `fdd0c266-5829-45d6-8ef4-023bb6339c02` | `Medical Portal` | **`orca60`** | `orca60` |
| `818222f0-7ab2-484f-bdc7-8323eba9a380` | `Orcanos` | *(unchanged)* | `orcanos` |

⚠️ **This was done against the explicit written advice in
[INTERNAL_TRACE_MERGE.md §6.1](INTERNAL_TRACE_MERGE.md#61-account_name-was-renamed-to-the-tenant-2026-08-29),
at the user's request.** Read that section before assuming anything about QMS AI still works: in QMS
`account_name` is a routing key carried in the `X-Account` header from the browser's `localStorage`
and in `?account=` on shared links, and neither followed the rename. The `account_llm_keys`
orphaning that section warns about *was* prevented — see below.

**Since 1.18.0 the console's login has nothing to do with any tenant.** Its sign-in methods
(Google / Microsoft / email+Orcanos, client ids, encrypted secrets) are master `platform_settings`
row **`console_auth`** (`lib/console-auth.ts`, SCHEMA.md §4); `PLATFORM_ACCOUNT` (was
`orcanosdemo`) is removed from the code. Sessions and audit rows carry the label
`account-management`. No `console_auth` row = no sign-in methods on the login screen. Google needs
`https://accounts.orcanos.ai/auth/callback` registered on that row's Google client.

**Renaming an account is a multi-table write.** `account_name` is a text key with **no foreign key**
in `auth_methods`, `account_llm_keys`, `account_usage_logs`, `account_provisioning` and
`security_audit_log`. The rename above updated the first three in one transaction through the
Management API `database/query` route (`account_provisioning` had no rows):

```sql
begin;
update auth_methods       set account_name='orcanosdemo' where account_name='demo';
update account_llm_keys   set account_name='orcanosdemo' where account_name='demo';
update account_usage_logs set account_name='orcanosdemo' where account_name='demo';
update accounts set account_name='orcanosdemo', updated_at=now() where id='8ecbef88-…';
-- and the same four for 'Medical Portal' → 'orca60'
commit;
```

`security_audit_log` was deliberately **not** rewritten. Its rows record the label an event actually
carried at the time; the seven historical `demo` rows stay `demo`. Expect the audit page's account
filter to show both spellings.

**Built — Orcanos-backed sign-in.** `POST /api/auth/local/login` verifies the password via
`QW_Login` instead of bcrypt-in-master. Blocked on `sql/002_orcanos_identity.sql` above until that
runs. Full record in *Orcanos sign-in* below and [`docs/platform/PLATFORM_AUTH.md`](docs/platform/PLATFORM_AUTH.md) §5.

---

## What this is

The Orcanos platform control plane, on Vercel. It manages tenant **accounts** —
databases, credentials, status, spend — plus the shared security audit trail.

It was extracted from the Accounts panel inside **Orcanos QMS AI**
(`c:\AI Projects\Orcanos QMS`, repo `zoharp/orcanos_qms_AI`), where it lived as
a modal in the chat sidebar gated to `@orcanos.com` admins. That panel is still
running. This app was built alongside it, not in place of it, so both can be
compared against the same production data before the old one is retired.

**The plan is that this app absorbs the rest of the platform's management
surface** — cost, users, AI setup — from QMS over time. Structure new work with
that in mind: a new area is a nav item in `AppShell` and a folder under
`src/app/`, not another modal bolted onto Accounts.

---

## The three things shared with QMS — do not break them

| Shared | Consequence of a mismatch |
|---|---|
| `JWT_SECRET` | Sessions stop interoperating. The token is the same HS256 JWT with the same claims (`sub`, `email`, `name`, `account`, `auth_method`, `iss: "orcanos-qms"`), so a token from either app works in the other. |
| `ENCRYPTION_KEY` | **Existing account secrets become undecryptable.** Five `*_encrypted` columns, AES-256-GCM, base64(12-byte nonce ‖ ciphertext ‖ 16-byte tag). `src/lib/crypto.ts` is wire-compatible with `backend/account_keys.py`. |
| The master Supabase | Both apps read and write the same `accounts`, `users`, `auth_methods`, `account_usage_logs`, `security_audit_log`, `account_llm_keys`. |

If you ever need to rotate `ENCRYPTION_KEY`, the QMS repo has the offline tool:
`backend/rotate_encryption_key.py`. It must run **before** the env var changes,
and it must cover both apps.

---

## Architecture

```
Browser ──▶ Next.js route handlers (Vercel, Node runtime)
                     │
                     ├──▶ master Supabase (PostgREST)   accounts, users, audit…
                     ├──▶ Supabase Management API        provisioning
                     ├──▶ Supabase Management API        bootstrap DDL (database/query)
                     ├──▶ customer SQL Server            connection test (mssql)
                     └──▶ customer Orcanos REST          QW_Login test
```

No backend of our own beyond the route handlers; no Cloud Run. Every privileged
credential is server-side only — **nothing is `NEXT_PUBLIC_`**, and no file under
`src/lib/` that touches `node:crypto` or a service key may be imported by a
client component.

That last rule already bit once: `normalizeOrcanosUrl` lives in its own
dependency-free `src/lib/orcanos-url.ts` precisely because both the forms and
the server need it, while `src/lib/orcanos.ts` reaches `decryptSecret`.

### Scripts

| File | What it does |
|---|---|
| `run_dev.bat` | Frees port 3100, creates + opens `.env.local` if absent (and stops — the app cannot start without it), installs deps on first run, `npm run dev` in the foreground so Ctrl+C works |
| `deploy.bat` | typecheck → `next build` → commit → fetch → push. **It asks nothing at all** — running the script is the approval, and the typecheck/build gates are what protect production. The commit message comes from the command line (`deploy.bat "Fix audit filter"`) or defaults to `Deploy <date> <time>`. Only a *failure* stops and waits; success ends on a 20-second `timeout` so a double-clicked window stays readable without blocking. If the remote is ahead it rebases first and then **re-runs typecheck and build**, because after a rebase the thing being deployed is no longer what was built; a conflict aborts cleanly and pushes nothing. |

Same shape as the `run_dev.bat` / `deploy.bat` pair in the traceability-matrix
project. Don't add scripts for things `npm` already does — the `.bat` files
exist because the team is on Windows.

### File layout

```
src/
├── app/
│   ├── page.tsx                     ◀── redirect by session
│   ├── login/, auth/callback/       ◀── sign-in + OAuth landing
│   ├── accounts/, audit/            ◀── the two sections (+ usage/, security/ … admin pages)
│   └── api/
│       ├── auth/…                   ◀── config, google, office365, local/login, me, logout
│       ├── accounts/…               ◀── list, create, [id], usage-logs, test-connection(s)
│       ├── accounts/provision/[jobId]  ◀── drives a provisioning job
│       ├── audit-log/
│       └── orcanos/test-login/
├── components/                      ◀── all 'use client'
└── lib/
    ├── env.ts          ◀── every env read, with a message naming the variable
    ├── crypto.ts       ◀── AES-256-GCM, wire-compatible with the Python
    ├── session.ts      ◀── JWT + cookie + requirePlatformStaff
    ├── login.ts        ◀── the shared tail of every sign-in
    ├── supabase.ts     ◀── master-DB PostgREST helpers
    ├── users.ts        ◀── users / auth_methods lookups
    ├── connections.ts  ◀── SQL Server + vector DB tests
    ├── orcanos.ts      ◀── QW_Login test + SSRF guard  (server only)
    ├── orcanos-url.ts  ◀── URL normalisation           (client-safe)
    ├── provisioning.ts ◀── the resumable job state machine
    └── audit.ts        ◀── security_audit_log writes
```

---

## The platform gate

```ts
user.role === 'admin' && user.email.endsWith(`@${PLATFORM_EMAIL_DOMAIN}`)
```

Identical to the QMS `require_orcanos_admin`. Three properties to preserve:

1. **API routes answer 404, not 403.** A non-staff caller must not be able to
   tell these routes exist. `requirePlatformStaff()` does this; use it in every
   new route handler.
2. **`role` and `email` come from the database on every request**, never from
   the JWT claims. Revoking an admin takes effect immediately, not at token
   expiry.
3. **The page-level check is not the boundary.** `accounts/page.tsx` redirects
   for UX; the route handlers are what actually protect the data.

### Orcanos sign-in (built 2026-08-28)

Email/password sign-in (`POST /api/auth/local/login`) verifies the password via
`QW_Login` rather than bcrypt against `users.password_hash`. Full specification
in [`docs/platform/PLATFORM_AUTH.md`](docs/platform/PLATFORM_AUTH.md) §5; the parts that matter here:

**The join key.** `QW_Login` returns no email — only `User_details.User_name`
(e.g. `"orca"`), which is unique per tenant, not globally. Two columns on
master `users` (`sql/002_orcanos_identity.sql`), unique on
`(orcanos_account, lower(orcanos_user_name))`:

```sql
alter table users
  add column orcanos_user_name text,
  add column orcanos_account   text;   -- QW_Login Virtual_dir / the account id
```

`orcanos_account` always holds one value today. **Kept anyway** — it carries
the tenant dimension, so going multi-tenant later is a data migration into a
`user_identities` table rather than a redesign. No synthetic email is invented.

**Person and credential are separate acts, resolved as two different columns:**

- **`orcanos_user_name`** is set by an admin, the same deliberate way the row's
  `email` is — there is no self-service or UI for this yet, so it is set
  directly in the Supabase SQL editor. The route refuses to even attempt
  `QW_Login` for a `users` row that has none (logged as `no_such_user`, same
  message as a missing row — no enumeration). Since 0.2.6 the sign-in form's
  first field may hold **either** this username or the row's `email` — both are
  admin-set, and `QW_Login` is always called with the stored
  `orcanos_user_name`, never with the string that was typed.
- **`orcanos_account`** is filled automatically, once, the first time that row's
  `QW_Login` succeeds — `lib/users.ts` `linkOrcanosAccount()`. Every login after
  that compares the fresh `Virtual_dir` against the stored value and denies on
  a mismatch (`orcanos_identity_mismatch`). Before writing it, the route checks
  no *other* row already claims that `(orcanos_account, orcanos_user_name)` pair
  (`orcanos_identity_already_linked`) — belt-and-suspenders on top of the unique
  index, which is the real guard against a race.

**The gate, as implemented in `api/auth/local/login/route.ts`:**

```
QW_Login IsSuccess
  && Virtual_dir === <tenant segment of the sign-in URL>   ← ⚠️ NO LONGER PINNED (0.2.7)
  && Is_admin === '1'                   ← fails closed
  && orcanos_account (once set) matches Virtual_dir
  && completeLogin() → isPlatformStaff(): users.role === 'admin' && email domain ← re-read every request
```

⚠️ **Superseded by 0.2.7–0.2.8 — the tenant is no longer pinned to
`PLATFORM_ACCOUNT`; it comes from the sign-in URL, which the login screen lets
you type. What keeps the paragraph below true is `ORCANOS_LOGIN_HOST_ALLOWLIST`
(`orcanos.com` by default): the host is pinned even though the tenant is not.
Read [SECURITY.md §9.2](SECURITY.md), finding B-1, before touching either.**
Kept as written because it is the clearest statement of what is being protected.

⚠️ Requiring Orcanos `Is_admin` is safe **only because the tenant is pinned**
(`identity.virtualDir !== account` is checked before `Is_admin`, both against
the pinned `PLATFORM_ACCOUNT`, never a client-supplied value). If the Orcanos
URL a login checks against ever becomes client-supplied, any customer's own
Orcanos administrator walks into the control plane. Master `role` stays in the
conjunction because `Is_admin` is read once at login and the session lives
24 h — `role` is the only instant kill switch.

Keep `password_hash` and `local_enabled` in the schema; QMS still uses both,
and this app still reads `local_enabled` as the gate for whether the "sign in
with email" form appears at all — only what happens *inside* that route
changed.

**Staff screen (1.9.0)** — `/staff`, `api/staff`, `lib/staff.ts` — sets `orcanos_user_name`/`role`
on a `users` row; no more SQL editor. Things to keep:
- **Staff = `users` rows on `@PLATFORM_EMAIL_DOMAIN`.** Not a table of its own. Adding an email that
  already has a row (QMS may own one) re-admits that row instead of inserting a duplicate.
- **Remove = `role = 'user'`, never a delete.** `users` is shared with QMS and keyed by email; demoting
  is the gate's instant kill switch here *and* in QMS (same check), and *Restore* undoes it.
- **Changing the username clears `orcanos_account`** — a stale tenant would refuse the next sign-in as
  `orcanos_identity_mismatch`; it is re-filled on the next successful sign-in.
- **A username already set on another row is refused (409)** — the login looks the name up across rows.
- **Nobody can remove themselves** — the last admin doing so locks everyone out.
- Audited as `staff_added` / `staff_updated` / `staff_removed` (*Users & access* group).
The console's sign-in settings (`console_auth`, 1.18.0) are still SQL / Management API only.

**Console permissions (1.15.0, corrected 1.15.1)** — full access = **Orcanos `Is_admin` at sign-in**, not anything set here.
Anyone else (Professional Services) gets the level ticked on the Staff screen: View ⊂ Change ⊂ Create ⊂
Ask Paul (`lib/console-access-key.ts`); nothing ticked = refused. There is **no Admin box** — don't add one.
- Master `platform_settings`: `console_access:<users.id>` `{level}` (Staff screen; existence = on the list)
  and `console_admin:<users.id>` `{orcanos_admin, at}` (written at every sign-in, read every request) —
  `lib/console-access.ts`. On the list = `role='admin'` (pre-1.15.0 staff) or a `console_access` row.
- **New staff get `role='user'`** — `role='admin'` makes a QMS platform admin; never set it for a PS person.
- `api/auth/local/login` **no longer refuses a non-Orcanos-admin**; `completeLogin` decides. Google/O365
  record `role='admin'` as their "Orcanos admin" answer.
- Account routes use **`requireAccess(level)`** (404 none / 403 too low). **Since 1.19.0 every screen but
  Staff / Credits / Environment opens at View** — `SCREEN_ACCESS` (`lib/console-access-key.ts`) drives the nav and
  `requireConsolePage()`; a new screen gets an entry there, its reads `requireAccess('view')`, writes `'change'`. A **new account route must pick a level** (table: CHANGELOG-v1.md
  1.15.0). Provisioning (billable) = Ask Paul; delete/move = full only.
- The gate is the routes; the UI (`AccessContext`, `useCan`) only hides what would refuse.
- ⚠️ Dropping the `Is_admin` refusal widens who can *attempt* a sign-in to any listed row's Orcanos user,
  admin or not; the tenant pin (`orcanos_account`) and the host allowlist are unchanged and still apply.

---

## Provisioning is a resumable job — this is the important design decision

`src/lib/provisioning.ts`. The QMS version is one generator streaming NDJSON
from a request that can run for minutes: create project → sleep-poll up to 300s
→ fetch keys → run DDL → insert the account row.

On Vercel that shape is unsafe. If the function hits its duration limit
mid-poll, a real and **billable** Supabase project exists with no `accounts` row
pointing at it and nothing recording that anyone asked for it.

So: `startProvisioning()` does only the fast part and persists a row in
`account_provisioning`; `tickProvisioning()` advances the job by exactly one
step; the client polls `POST /api/accounts/provision/:jobId` every 4s. A
timeout, redeploy or closed browser costs one tick, not the job.

States: `creating_project → waiting_healthy → fetching_keys → running_schema →
saving_account → done`, or `error`.

Things to keep:

- **Secrets on the job row are encrypted, and nulled at `done`.** The generated
  Postgres password and the fetched service_role key both pass through
  `account_provisioning`; neither ever rests in plaintext.
- **The service key is written to BOTH `db_password_encrypted` and
  `vector_db_password_encrypted`.** The legacy `db_*` pair is still read on some
  QMS paths. Populating only one leaves a tenant half-broken in ways that show
  up much later.
- **`readServiceKey()` is deliberately lenient about response shape.** The
  Supabase Management API field names were never verified against a live org —
  the Python carries the same caveat in its docstring. Verify against a real
  response the first time this runs end to end, and tighten it then.
- **Orphan projects are findable.** The query is at the bottom of
  `sql/001_account_provisioning.sql`. Check it after any failed run.

⚠️ **Never open a direct `pg` connection to `db.<ref>.supabase.co` from this app.**
That hostname publishes **only an AAAA record** and Vercel functions are
IPv4-only, so it fails with `getaddrinfo ENOTFOUND` — which reads like a wrong
hostname, not a missing address family. Until 1.0.0 `running_schema` did exactly
that and failed on every real run (orphans `klrgfaddrnnawvagomxr` 2026-08-31 — since
deleted, verified 2026-10-14 — and `aiydgrmdhecxwnzlddmd` 2026-09-30). **Since 1.0.0 it POSTs the bootstrap file to
the Management API `/projects/<ref>/database/query` route** — HTTPS, same org
token, no DB password needed. Keep it that way.

**A failed job is resumed, never restarted.** Pressing Create again makes Supabase
refuse the second project (*"Project with name … already exists"*) while the
first stays billed. `retryProvisioning()` / `POST …/provision/:jobId {retry:true}`
/ the modal's *Retry* button resume a job that has a `project_ref` and no
`account_id` — and since 1.0.1 so does **Create** for the same name
(`findResumableJob`), since a closed dialog loses the Retry button. **Since 1.4.1
`findResumableJob` skips a job whose project answers a definite 404** — a project
deleted by hand otherwise turns its dead job into a permanent block on that name
(pcure: `klrgfaddrnnawvagomxr`, deleted, made every create answer "already created in
the US region … delete the project first"). Any other answer still resumes — a
wrongly skipped live job bills a second project. Still open: the `accounts` row is written *last*, so a job
abandoned before *Retry* is an orphan findable only via the query in
`sql/001_account_provisioning.sql`.

⚠️ **`sql/bootstrap_new_account.sql` is GENERATED from orca60 — never hand-edit it.**
orca60 is the per-account schema master (decided 2026-09-30). After a QMS per-account
migration reaches orca60, run `node --env-file=.env.local scripts/snapshot-bootstrap.mjs`
and ship the result. The old hand copy was frozen on 2026-08-28 and gave every new
account a database without agents, 510(k), DHF or MDSAP. A stale bootstrap is not fatal
but is reported: the job's final message lists the migrations the new DB lacks vs
orca60 (`schemaDriftNote`). Full account: [SCHEMA.md §6](SCHEMA.md#6-sqlbootstrap_new_accountsql).

---

## ⚠️ Data residency (`accounts.region`) — nothing here fails loudly

`region` is `'us'` or `'eu'` and it is **one decision three unrelated stores must obey**: the
tenant's own Supabase project, which **regional traceability instance of the active environment**
holds its `account_access` row (see *Traceability environment* below), and eventually which LLM
endpoint its AI calls may reach. Full account: [SCHEMA.md](SCHEMA.md) → *`region` is immutable*,
and the header comment in [`src/lib/regions.ts`](src/lib/regions.ts).

The part to internalise before touching any of it: **a wrong region produces no error anywhere.**
A tenant provisioned in the wrong region works perfectly. A tenant looked up in the wrong
instance simply appears not to exist. A US LLM call for an EU tenant returns a normal answer. So
the invariants are enforced structurally, and each one will look like pointless strictness until
it saves you:

- **No fallback between regions, ever.** A region the active environment has no URL + password for
  is absent (`traceRegions()`), and `lib/trace.ts` throws. A fallback here writes EU data to the US.
- **`parseRegion` (refuse) vs `coerceRegion` (default to `us`)** are different functions on
  purpose. User input gets the first; a row written before the migration gets the second.
- **A write follows the row it was read from.** `listTraceAccounts()` tags every row with its
  region and `saveTraceAccount()` routes on that tag — callers never pass a region, so they
  cannot pass the wrong one. A row with no tag is refused.
- **`POST /api/accounts/move` has two response shapes, and `res.ok` is not the verdict.** Anything
  decidable before the first write is ordinary JSON with a status code; once the move starts the
  response is **NDJSON** (`Content-Type: application/x-ndjson`) streaming one line per step, and the
  result is the terminal `done`/`failed` line — the transport is 200 either way, because a status
  code cannot be changed after the first byte is flushed. A caller that checks `res.ok` and returns
  will report a failed move as a success. A stream that ends with **no** terminal line is the
  timeout case and must not be re-run blindly: that is how a tenant ends up in both regions. Step
  keys live in `lib/move-steps.ts` (client-safe) and must match the ones the route emits.
- **The value is immutable.** `PATCH /api/accounts/:id` answers 400. Changing it moves no data; it
  only records the account as living somewhere it does not, which is worse than the original error.

- **⚠️ A licence shown here is not a feature the customer can see.** This console reads
  `account_access` on the regional instance, so it answers *"is this account licensed"* — never
  *"is this deployment wired for it"*. The EU app has no `ASK_PAUL_APP_URL` /
  `ASK_PAUL_SSO_SECRET` and no `ANTHROPIC_API_KEY`, and both of those fail **closed**: an EU
  tenant with `allow_ask_paul = 1` sees no Ask Paul button at all. That combination — a green
  licence here and a missing feature there — reads exactly like a botched region move, and is
  not one. Check `fly secrets list -a traceability-matrix-eu` before changing a licence. Full
  per-secret table in the traceability repo, Critical Note #57.
- **⚠️ Do not resolve that by copying the US secrets.** `ASK_PAUL_APP_URL` points at a US-hosted
  app backed by a US Supabase vector store, and `ANTHROPIC_API_KEY` is the US endpoint. Either one
  set on the EU app sends EU personal data to the US through the deployment that exists to stop
  exactly that — and it would look like the feature finally working.

Still outstanding before an EU customer can be onboarded: the EU Fly app's **EU-only** Litestream
bucket (Tigris replicates globally by default), region-routing for AI calls, and an EU Ask Paul
deployment. Until the active environment has an EU instance, `POST /api/accounts` refuses `region: 'eu'`.

## ⚠️ Traceability environment (1.13.0) — Fly.io → Orcanos AWS

Traceability is moving from Fly.io + SQLite to the Orcanos AWS environment + PostgreSQL. `/environment`
picks **one active environment for everyone**: `fly` (Fly.io + SQLite), `aws_staging`
(`stage.orcanos.com`, **EU only** — US accounts are absent and US creates refused while it is active), `aws_prod` (`ushub.orcanos.com` = US, `hub.orcanos.com` = EU). Each has, per
region, an admin API URL, an admin password (AES-GCM, never returned) and the user-facing app URL.
Stored in master `platform_settings` key `trace_environments` (`lib/trace-env.ts`, shapes in
client-safe `lib/trace-env-key.ts`); every trace call resolves it (15 s cache per instance).
- **This app never opens the trace database** — SQLite vs Postgres is a label here, not a code path.
- **All accounts move at once** (one DB per environment). Switching shows the *other* database's
  accounts; it copies nothing. The data move is done on the traceability side.
- **No fallback between environments.** AWS unreachable = an error banner, never a read of Fly —
  that would show accounts as missing and write licences into the wrong database.
- **Fly falls back to the old env vars** when its fields are blank (`TRACE_API_URL(_EU)`,
  `TRACE_ADMIN_PASSWORD(_EU)`); AWS never does. No `trace_environments` row = Fly = pre-1.13.0 behaviour.
- `traceRegions()` / `traceConfigured()` are **async** since 1.13.0 — always `await` them; a missing
  `await` on `traceConfigured()` is a Promise, always truthy, and silently skips the "not connected" path.
- The token cache is keyed `env|region|url`; *Test connection* sends a **stored** password only to
  its **stored** URL (typed URL needs a typed password).
- **On AWS, traceability is under `/traceability`** (`https://hub.orcanos.com/traceability`). The host
  root 302s to www.orcanos.com — an HTML answer, which used to surface as "Unexpected token '<'".
- **`hub.orcanos.com/traceability/admin` 302s back to this app** (checked 2026-11-18, hub + ushub). That's by
  design: this app is the AWS admin. The old password page appears there only if the AWS operator sets
  `ADMIN_SCREEN=1` + `ADMIN_PASSWORD` and restarts/recreates the service (details: traceability-matrix
  CLAUDE.md → `/admin`).
- **A 401 from *Test connection* is an AWS-side problem, not this app's.** Traceability answers 503
  when `ADMIN_PASSWORD` is unset, so 401 means it runs with a *different* value. It reads a real
  environment variable **before** `.env` (`load_dotenv` never overrides) and only at start-up —
  check for an overriding env var and restart. Prove it on the server with
  `curl -X POST http://127.0.0.1:<port>/api/admin/login -d '{"password":"…"}'` before blaming the
  console. Repeated failures lock the caller's address out (403).
- **Status 2026-11-18:** hub up but rejects the expected password (401); stage 401 (503 at times);
  ushub 503 (not running). The console stays on Fly until an AWS environment tests green.

## Non-obvious behaviour worth preserving

1. **A blank password field means "keep the stored secret."** Only non-empty
   values are sent, and `PATCH /api/accounts/:id` only encrypts non-empty
   values. Sending an empty string would wipe a working credential.
2. **A new vector key cannot be saved until it has tested green.** The key is
   write-only from the UI's point of view, so a bad one is undetectable until
   the tenant's next query fails. Editing any vector field clears the cached
   test result — otherwise a green tick from the previous value would authorise
   saving a different one.
3. **`{success: null}` is a third state**, not a failure. It means "nothing
   configured to test" and renders neutral. Without it, every account with no
   Orcanos DB looks broken.
4. **`GET /api/accounts/:id` returns an explicit column allow-list containing
   zero `*_encrypted` columns.** No ciphertext reaches the browser, so there is
   nothing to attack offline. Check any column you add.
5. **`POST /api/orcanos/test-login` pins the URL when it falls back to a stored
   password.** If no password is typed, it uses the account's saved credential
   AND the account's own saved `orcanos_api_url` — a decrypted secret must never
   be sent to a client-chosen host. There is also an SSRF guard
   (`isSafeExternalUrl`) blocking loopback, private ranges and metadata
   endpoints.
6. **Route precedence.** `api/accounts/test-connection` and
   `api/accounts/provision` are static segments sitting beside the dynamic
   `api/accounts/[id]`. Next resolves static first, which is what makes them
   reachable. Don't rename them to something that looks like an id.
7. **The OAuth `state` check is a hard failure here.** QMS skipped it when no
   local state existed, for compatibility with its legacy Supabase path. There
   is no legacy path here, so skipping would only buy a CSRF hole.
8. **There are two deletes, and only one removes everything.** `DELETE /api/accounts/:id`
   (QMS parity, no longer wired to any button) removes the master rows only. Since 1.1.0 the
   account window's **Overview → Delete this account…** (typed `DELETE`, checked server-side too)
   calls `POST /api/accounts/delete`: traceability purge + region directory → the Supabase
   project(s), including orphans from failed provisioning jobs → master name-keyed rows →
   `accounts` **last**, so a partial failure stays in the list and is re-runnable. It refuses
   the master project, a project or tenant another account still uses, and a
   tenant that differs from the one the server derives. `security_audit_log` and `users` are
   kept on purpose. **Never run against a live customer without a backup — nothing is
   recoverable, Supabase included.**
9. **A Vercel environment change does nothing until something redeploys.**
   Vercel snapshots env vars into each deployment. Editing a variable and
   reloading the site shows the *old* value indefinitely, and a code push that
   happens to land afterwards picks up the new one — which makes it look like
   the code fixed it. Order is always: change the variable, **then** redeploy.
   Cost 2026-08-30: a deploy, then a second deploy, to change one string.
10. **`TRACE_ADMIN_PASSWORD` must equal the traceability instance's own
    `ADMIN_PASSWORD`.** They are two names for one shared secret, in two clouds
    (Vercel and Fly). Change one and the Traceability/Training columns go blank
    behind a banner. `TRACE_API_URL` and `TRACE_ADMIN_PASSWORD` must move
    **together** — pointing at Fly while keeping the local password turns
    "fetch failed" into a 401, which reads like a different bug.
11. **The Ask Paul pill is a licence, not a switch.** It writes
    `account_access.allow_ask_paul`, which is one of *three* ANDed gates; the
    other two — the user's Orcanos `O` letter, and the traceability
    deployment having `ASK_PAUL_SSO_SECRET`/`ASK_PAUL_APP_URL` set — are
    invisible from this console. Only the deployment gate fails closed, so the
    pill can read "licensed" while the button is hidden from everyone. Full
    table in traceability-matrix's `INTERNAL_ACCOUNT_ADMIN.md`.

    **Since 0.3.2 it cannot be turned ON without a database** (`vector_db_host`
    or `db_host`) — it is the only module with a per-tenant vector store, and
    licensing it without one is a hand-off into an app with nothing behind it.
    Enforced on all **four** surfaces *and* their routes — `POST /api/accounts`,
    `PUT /api/accounts/modules`, `PUT /api/accounts/trace/:tenant`, and
    `PATCH /api/accounts/:id` for the account editor's **Status** switch, which
    writes `is_active` and is therefore an Ask Paul control despite its label
    (0.2.4 removed the Status *pill* for exactly that reason and missed this
    one). Keyed on `ASK_PAUL_NEEDS_DB` / `askPaulDatabaseExists()` in
    `lib/modules.ts`. A no-database account is consequently **created
    inactive**. The `PATCH` check reads the row the patch *produces*, so the
    vector host and the switch can be saved together.
    **Turning it OFF is never blocked** and the server checks only a transition
    to on — a pre-3.27.0 row has no `allow_ask_paul` column and reads as
    licensed, so blocking its save would lock the dialog for most tenants.
    Until 1.0.0 `running_schema` could not run from Vercel (see
    *Provisioning* above), so Ask Paul could not be licensed at creation time;
    the fallback still works: create the account, add the DB on the account
    window's **Ask Paul** tab (*Vector DB*), then use the pill. **A
    traceability-only tenant has no *Vector DB* section** (no master row to hold
    it); since 1.4.1 that tab offers **Create Ask Paul database** instead, which
    runs provisioning named after the tenant with `modules: {}` so its existing
    licences are untouched. Don't route it through the Create account form — that
    sends every module tick and would rewrite them. Since 0.6.0 all four Ask Paul controls —
    licence, kill switch, database, delete — are on that one tab; before it, the
    licence was inside the Traceability dialog and the database under
    *Account & databases*, which is why this note used to name two screens.
12. **The traceability `account_access` row is what makes a tenant exist**, and a
    module licence is just a column on it. No row means the tenant cannot sign in
    to traceability at all — the list renders that as a dash, which is *no answer
    from this source*, never "off". Since 0.3.3 **every account creation writes
    the row** (even with no module ticked) and **licensing Traceability or
    Training on a tenant without one creates it**; before that the pill 404'd and
    the only repair was the trace instance's own `/admin` page. Two things to
    keep: a new row is licensed for **nothing** (explicit `0` — an *absent*
    column reads as licensed, which is a fail-open for pre-3.23.0 rows and a
    wrong default for new ones, `newTraceAccountRow` in `lib/trace.ts`), and
    **Ask Paul never creates the row** — a row that can sign in but reaches no
    module is what the "at least one module" invariant exists to prevent.

    **The row is keyed on the Orcanos tenant, which master does not store.** It
    is parsed out of `orcanos_api_url`, and with no URL there is nothing left but
    the account name — true since the 2026-08-29 rename, a guess otherwise.
    `traceTenantForAccount()` (`lib/orcanos-url.ts`, client-safe) returns how it
    decided; the create form shows it and the audit event records `tenant_from`.
    ⚠️ **Every reader must use that same rule** — `tenantOf` in `lib/modules.ts`
    delegates to it since 1.3.1. Before that the list's merge had no name
    fallback, so an account created without a URL never claimed the row its own
    create wrote and was **listed twice** (one row with no modules, one
    "trace-only" with the licences) — which reads exactly like create running
    twice, and is not. A new tenant derivation anywhere brings that back. Set
    the URL on the **Orcanos** tab, which shows the tenant it derives and flags
    the fallback. The real fix is an `accounts.orcanos_tenant` column.

13. **The login screen's failure message is deliberately useless.** Every path
    in `api/auth/local/login` returns `Invalid credentials` — missing row, no
    `orcanos_user_name`, wrong password, wrong tenant, not an Orcanos admin,
    identity already linked. The distinguishing `reason` goes only to
    `security_audit_log`. Diagnose from that table, never from the screen.

14. **`accounts` has five NOT NULL columns with no default**, four of which are
    the legacy `db_*` pair — `db_type`, `db_name`, `db_user`,
    `db_password_encrypted`. Nothing in this app's code hints at it, because
    until 0.3.0 every insert came from the provisioning job, which fills them
    from the project it just created. Omit one and PostgREST answers `23502`
    with the offending column name usually truncated out of the message. Full
    list and the query to re-check it in [SCHEMA.md §2](SCHEMA.md).
    **`tsc` and `next build` cannot catch this** — a database constraint is
    invisible to both. Verify a new insert shape by actually running it against
    the live table and deleting the row, not by building.

15. **The regulatory-module defaults live in two repos and must match.**
    `accounts.regulatory_modules` (`sql/007`, 1.4.0) stores only the switches
    someone changed; a missing key means the default. This app's default is
    `REGULATORY_DEFAULTS` (`src/lib/module-catalog.ts`); Ask Paul enforces with
    its own `REGULATORY_MODULE_DEFAULTS` (`backend/api.py` in Orcanos QMS:
    `fda_510k` and `mdsap` on, `standards` off). Change one without the other and
    the console shows a module as on while Ask Paul hides it, or the reverse.
    **New accounts don't use the defaults:** both create paths (`POST /api/accounts` and
    provisioning's `tickSavingAccount`) write `NEW_ACCOUNT_REGULATORY` (all off, 1.6.1)
    into the row. Never flip `REGULATORY_DEFAULTS` to get that — it would switch 510(k)
    and MDSAP off for every existing account with no stored key.
    Adding a fourth module means changing the key in both places plus Ask Paul's
    `_REGULATORY_ROUTE_PREFIXES`. The Standards module itself is specified in
    Orcanos QMS `MD files/STANDARDS_MODULE.md`.

---

## Credits setting (1.5.0)

`/credits` edits master `platform_settings` key `credits` (`credits_per_usd`, `markup`; `sql/008`) — one
setting for every account, read by Ask Paul (`credit_settings()` in its `backend/api.py`, 30 s cache) to show
customers credits instead of $/tokens. Defaults (100 / 1.0) live in three places — the route, `CREDITS`
fallback in `usage-logs/route.ts`, and Ask Paul's `CREDIT_DEFAULTS` — change them together. A missing table
reads as defaults and saving answers 409; the migration is applied by hand, not by this app.

## AI credit limits (1.12.0)

Daily / weekly / monthly AI credit limits per account, enforced by **Ask Paul and Traceability** before every
AI call. Default for everyone on `/credits` (*Default credit limits*, below the conversion), an account's own on
its window's **Credit limits** tab. Master `platform_settings`: `credit_limits` = the default
(`{"day":1000,"week":3000,"month":10000}`, 0 = no limit), `credit_limits:<tenant>` = one account's own —
**no row = follows the default**, so changing the default reaches every such account at once; only accounts
with a row are offered in the *Apply to accounts with their own limits?* dialog (ticked = row deleted).
Keyed on the tenant (`kindKeyOf`, like `account_kind:`); Ask Paul derives the same key from its account's
`orcanos_api_url` segment, else `account_name` — a different derivation anywhere splits one account's limits.
Defaults live in **three** places — `CREDIT_LIMIT_DEFAULTS` in `lib/credit-limits-key.ts`, Ask Paul's and
traceability's `backend/credit_limits.py` — change them together. Usage is combined: Ask Paul from master
`account_usage_logs` (minus `traceability:*` rows), Traceability from its own `ai_usage` (here via trace
`GET /api/admin/accounts/{account}/credit-usage`; a 404 = older trace build, counted 0 with a note).
Periods are UTC calendar periods (Monday weeks). Both apps **fail open** on any read error and cache 15–30 s,
so a limit can be overshot by the calls in that window. ⚠️ **Traceability has no `MASTER_SUPABASE_*` Fly
secrets (checked 2026-11-13):** until they are set it enforces the default limits on its own usage only,
and Ask Paul does not see Traceability's usage. Audited: `platform_setting_changed` (key `credit_limits`,
incl. which accounts were reset) and `account_credit_limits_changed`.

## Account type (1.11.0)

Every account is labelled Customer, Partner, Demo or Sandbox (one list: `ACCOUNT_KINDS` in
`lib/account-kind-key.ts` — add a type there, in `AccountKind`, and as a `.acl-kind--<key>` colour) (Accounts grid *Type* column, filter on Accounts and Usage, one
shared `localStorage` choice). Stored in master `platform_settings` as `account_kind:<tenant>` — one row per
tenant, **no row = Customer** (nothing was seeded). Keyed on the tenant via `kindKeyOf`
(`lib/account-kind-key.ts`), the same tenant string Usage uses — don't key it on the master uuid, most rows
have none. A tenant rename orphans the label (no FK). It gates nothing. Details: SCHEMA.md §10.

## Security (1.18.0, 2026-12-12)

Nav **Security** (`/security`, any staff since 1.19.0) — `components/SecurityClient.tsx`, proxy `app/api/security/route.ts`
→ `lib/trace.ts` `getSecurityControls` → traceability `GET /api/admin/security/controls` (`security_controls.py`).
Shows every Traceability control (rate limits per address / session / anonymous, sign-in throttles, admin lockout,
Supplier Portal locks, upload caps, invitation + AI credit quotas, alerts, watchdog) with the number in force, accounts
near (≥ 70 %) or at a limit (click = every limit), whole-server gauges, client addresses; 30 s refresh, per region.
Read-only, no audit entry. A 501 = the region runs an older trace build. Counters are in the trace server's memory
(0 after a restart, per machine). Not seen in a browser yet; needs both deploys. Trace trap Note #153.

## Presentations (1.10.0)

`/presentations` (staff only, nav before *Audit log*) shows who opens the customer decks served by
traceability-matrix (`/orcanos-<deck>.html`): views, visitors, average time, per-slide drop-off, country,
referrer, device, language, views per day and UTM campaign / link. Data = trace `deck_events` (trace 2026-11-06,
`deck_analytics.py`) through `GET /api/admin/decks/stats` via `getDeckStats()` in `lib/trace.ts` → `api/presentations`
(`requirePlatformStaff`, region from `traceRegions()`). A trace 404 (older build) → **501**, shown as "deploy
traceability-matrix first". Each region counts its own visitors — no merged view. Read-only, so nothing is
audited. The DB-IP attribution line on the page is a licence condition (CC BY 4.0) — keep it.

## Presentation links (1.16.0)

The decks are **not public** since traceability-matrix 6.1.0 (`deck_links.py`, 2026-12-09, user: "they are open on the
internet"). `/presentations` → **Personal links** (`components/DeckLinks.tsx`, top of the page): name + days (4 / 7 / 14 /
30 / other / Never) + *Internal* (not counted in stats) → `https://traceability.orcanos.ai/d/<code>`; one link opens every
deck + the viewer; Extend (= today + days) / Cancel (final). `api/presentations/links` (`requirePlatformStaff`) always calls
the **US** instance (user: presentations are not per region; EU redirects deck requests to US) via `listDeckLinks` /
`createDeckLink` / `setDeckLinkExpiry` / `cancelDeckLink` in `lib/trace.ts`; every write is audited
(`presentation_link_created|changed|cancelled`, group *Secrets & keys*). Trace 404 → 501 "deploy traceability-matrix first".
**Who opened it** (2026-12-10, folded into 1.16.0): the deck stats (`components/PresentationsClient.tsx`) show the link
names — `people` on each deck row, a `by_viewer` table on a deck's page (views, furthest slide, time, last view). Read
from trace `GET /api/admin/decks/stats`; an older trace build simply sends no names (column shows —).

## Jira (Integrations) licence (1.6.0) — and taking over the trace `/admin` page

**The switch.** Module key `integrations` (label **Jira**) = trace `account_access.allow_integrations`
(traceability-matrix 4.25.0+). OPT-IN like Risk/BOM: absent reads as OFF, and turning it on against an older
instance answers 409 instead of being silently dropped. It is in the Modules popover and the Traceability
tab; the create form does not offer it. It is **not** a reachable module on its own.

**No Jira secrets here — ever.** Many customers share each trace database, so every Jira credential (the
account's own Atlassian app, API tokens, the integration's Orcanos user) is entered by that account's admin
on its Integrations screen in the trace app and stored encrypted under its `account_id`. There is no shared
Orcanos Atlassian app any more (trace 4.26.0, its Critical Note #105). Don't add one back here.

**The trace `/admin` page is retired (trace 4.26.0)** and redirects here. This app now owns everything it
did. Still **to build** (per region, over the existing `/api/admin/*` routes in `lib/trace.ts`'s `call()`):
1. a platform **Traceability** settings page (nav item + `src/app/traceability/`): the **global default AI
   engine** — `saveTraceAiConfig('*', …)` / `testTraceAiConfig` / `getTraceEngine().global_default` (closes
   G3 in INTERNAL_TRACE_MERGE.md) — and **blocked addresses** (`GET /api/admin/blocked` →
   `{blocked, paused, stages}`; `DELETE /api/admin/blocked/{ip}`). Paused entries are per machine.
2. a **traceability section on `/disaster-recovery`** (today Supabase only): `GET /api/admin/dr/status`
   (database, disk, replication, session_crypto, local copies, keys), `GET /dr/replica`, `GET /dr/runbook`,
   `POST /dr/verify`, `POST /dr/checkpoint`, `GET|POST /dr/local`, `DELETE /dr/local/{name}`. Never proxy the
   backup **download** (the whole multi-tenant DB through Vercel) — leave it off.
Every write audited (`platform_setting_changed` / a new `trace_dr_*` event in `audit-events.ts`).

## Known deltas from QMS

Full list with reasoning in `README.md` → *Known deltas*. The one that is an
open operational risk rather than a decision:

⚠️ **SQL Server reachability.** Tests use `mssql`/tedious because Vercel has no
ODBC driver. A customer SQL Server firewalled to the Cloud Run egress IPs will
refuse Vercel. Confirm against a real customer account before retiring the QMS
panel.

---

## Conventions

- **Colours are tokens** in `src/app/globals.css` — Orcanos purple `#5C35A8`,
  orange `#F5A623`, sidebar `#EAE5F5`, Inter. No hex literals in components.
  The `ui-ux` skill is the reference.
- **`.acl-*` class names are kept from the QMS `AccountsList.css`** so the two
  implementations stay easy to diff while both exist. Once QMS's panel is gone,
  renaming them is fair game.
- **No UI library.** Plain CSS, as in every other project here.
- **Errors are shown.** The QMS panel swallowed load failures and discarded the
  delete warning. Don't reintroduce that.
- **Every new route handler starts with `requirePlatformStaff()`.**

---

## What NOT to do

- Don't add a `NEXT_PUBLIC_` variable for anything in `.env.example`. All of it
  is privileged.
- Don't import `lib/orcanos.ts`, `lib/crypto.ts`, `lib/supabase.ts`,
  `lib/session.ts` or `lib/provisioning.ts` from a `'use client'` component.
- Don't return a `*_encrypted` column to the browser.
- Don't change `JWT_SECRET` or `ENCRYPTION_KEY` independently of QMS.
- Don't turn the 404s in `requirePlatformStaff` into 403s.
- Don't restore the streaming create endpoint — read the provisioning section
  above first.
- Don't remove the QMS Accounts panel until the checklist in `README.md` →
  *Retiring the QMS panel* is done.
- Don't `git push` without being asked — a push to `main` deploys to production.

---

## Testing

The full plan is [TESTING.md](TESTING.md). Two things to internalise:

- **Only sign-in has run against the master database.** Google sign-in is
  verified, and since 2026-08-30 so is Orcanos sign-in and the accounts list.
  Nothing that **writes** — account detail, provisioning, billing — has been
  exercised. See *Current state* above.
- **The encryption-key check comes first.** Open an existing account and run
  *Test Orcanos DB* before saving anything. A wrong `ENCRYPTION_KEY` renders
  plausible screens and then corrupts credentials on the first save.

Short regression loop after a change:

1. `npx tsc --noEmit` and `npx next build`
2. Sign in and out
3. List loads with correct totals
4. Open an account; all three connection tests behave
5. Save a non-secret change
6. `GET /api/accounts` signed out → **404**
7. `/audit` shows the events from 2 and 5
