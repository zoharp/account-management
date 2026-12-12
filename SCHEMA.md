# account-management — Schema

Every table this app touches lives in the **master / platform Supabase** — the
same database the Orcanos QMS backend calls `SUPABASE_URL`. This app creates no
database of its own.

Six of the seven tables are **shared with QMS**, which still reads and writes
them. Only `account_provisioning` belongs to this app alone.

- [ARCHITECTURE.md](ARCHITECTURE.md) — how these are used
- [SECURITY.md](SECURITY.md) — what may and may not leave the server
- QMS `MD files/SCHEMA.md` §10, §18, §19 — the authoritative definitions of the
  shared tables. Column shapes in `src/lib/types.ts` track those sections.

---

## 1. Ownership

| Table | This app | QMS | Owner of the definition |
|---|---|---|---|
| `accounts` | read / write | read / write | QMS `SCHEMA.md` §10 |
| `users` | read, `last_login_at` write | read / write | QMS `SCHEMA.md` §6, §12 |
| `auth_methods` | read | read / write | QMS `SCHEMA.md` §12 |
| `account_llm_keys` | read (status only) | read / write | QMS `SCHEMA.md` §10 |
| `account_usage_logs` | read | write | QMS `SCHEMA.md` §18 |
| `security_audit_log` | write, read | write, read | QMS `SCHEMA.md` §19 |
| `account_provisioning` | **read / write** | not used | **this app**, `sql/001_account_provisioning.sql` |

Nothing here is a per-tenant table. Tenant vector databases are touched only
once, during provisioning, to run the bootstrap DDL.

## 2. `accounts` — the tenant registry

One row per customer. The column groups matter more than the individual names:

| Group | Columns | Purpose |
|---|---|---|
| Identity | `id` (uuid), `account_name`, `is_active`, `created_at`, `updated_at` | `account_name` is matched **case-insensitively** everywhere — `accountCiFilter()` in `lib/supabase.ts`, a PostgREST `ilike` with `%`, `_` and `\` escaped — and is **unique on `lower(account_name)`**, `sql/004_account_name_unique.sql`. See below. |
| **Residency** | `region` | `'us'` or `'eu'`, `not null default 'us'`, CHECK-constrained. **Owned by this app** — `sql/003_account_region.sql`. See below. |
| Legacy DB pair | `db_type`, `db_host`, `db_name`, `db_user`, `db_password_encrypted`, `connection_string` | Still read on some QMS paths. Kept in sync with the vector pair. **Four of these are NOT NULL — see below.** |
| Vector DB | `vector_db_type`, `vector_db_host`, `vector_db_name`, `vector_db_user`, `vector_db_password_encrypted`, `vector_connection_string` | The account's own provisioned Supabase project. `vector_db_password_encrypted` holds its `service_role` key. |
| Orcanos SQL Server | `orcanos_db_type`, `orcanos_db_host`, `orcanos_db_name`, `orcanos_db_user`, `orcanos_db_password_encrypted`, `orcanos_connection_string` | The customer's own Orcanos database, read-only. |
| Orcanos REST | `orcanos_api_url`, `orcanos_username`, `orcanos_password_encrypted` | QMS `SCHEMA.md` §16. |
| Regulatory modules | `regulatory_modules` (jsonb) | `{fda_510k, mdsap, standards}` booleans. A missing key means the default: 510(k) and MDSAP on, Standards off. Accounts created from 1.6.1 on get all three written as `false`. **Owned by this app** — `sql/007_regulatory_modules.sql`. Read by Ask Paul per request. |

**Five `*_encrypted` columns**, all AES-256-GCM under the shared
`ENCRYPTION_KEY`: `db_password_encrypted`, `vector_db_password_encrypted`,
`orcanos_db_password_encrypted`, `orcanos_password_encrypted`, and
`account_llm_keys.api_key_encrypted`.

Three rules that are easy to break:

1. **A provisioned service key goes into `db_password_encrypted` *and*
   `vector_db_password_encrypted`.** Populating only one leaves a tenant
   half-broken in ways that show up much later.
2. **A blank password field means "keep the stored secret."** `PATCH
   /api/accounts/:id` only encrypts non-empty values. Writing an empty string
   would wipe a working credential.
3. **Renaming `account_name` is a multi-table write.** It is a text key with
   **no foreign key** in five tables — `auth_methods`, `account_llm_keys`,
   `account_usage_logs`, `account_provisioning` and `security_audit_log` — plus
   `PLATFORM_ACCOUNT` in the environment, QMS's `X-Account` header (out of
   `localStorage`) and `?account=` on QMS shared links. `PATCH
   /api/accounts/:id` therefore refuses it: `account_name` is deliberately
   absent from the writable field list in `api/accounts/[id]/route.ts`. A rename
   is a hand-run transaction. Worked example, with what was and was not updated:
   [CLAUDE.md](CLAUDE.md) → *Current state* (2026-08-29) and
   [INTERNAL_TRACE_MERGE.md §6.1](INTERNAL_TRACE_MERGE.md#61-account_name-was-renamed-to-the-tenant-2026-08-29).

### `account_name` is unique, and the index is the only check that counts

`accounts_account_name_lower_key` — a unique index on `lower(account_name)`,
`sql/004_account_name_unique.sql`. Three checks refuse a duplicate name and only
this one cannot race:

| Where | What it does |
|---|---|
| `CreateAccountModal` | Greys out **Create** and explains, matching master account names *and* traceability tenants. A convenience — it is comparing a list the browser loaded some time ago. |
| `POST /api/accounts` | 409 on an existing `accounts` row, and 409 on an **in-flight `account_provisioning` job** for the same name. |
| The index | Refuses the INSERT. |

The API checks then inserts, and on the provisioning path those two are *minutes*
apart — the name is checked when the job starts, the row is written by
`tickSavingAccount` once the Supabase project is healthy. That is why the
in-flight-job check exists (nothing else marks the name as taken during the gap)
and why the index exists (the gap cannot be closed in application code). Both
insert sites treat a `23505` as "already exists": the route answers 409, and
`tickSavingAccount` fails the job with a message naming the orphaned Supabase
project, because that project is real and billed and only an operator can decide
what happens to it. `isUniqueViolation()` in `lib/supabase.ts` is the detector.

Uniqueness is *case-insensitive* because every reader is. Two rows differing only
in case would be indistinguishable to `accountCiFilter()`, and since
`account_name` is an FK-less text key in five tables (rule 3 above), every one of
those lookups takes `rows[0]` — arbitrarily one tenant's LLM key, auth config or
usage read against the other's account.

`GET /api/accounts/:id` returns an explicit column allow-list containing **zero**
`*_encrypted` columns. Check any column you add against that list.

### ⚠️ `region` is immutable, and every way it goes wrong is silent

`region` is GDPR data residency, and it is one decision that **three stores with nothing joining
them** must obey:

| # | Store | Follows `region` via |
|---|---|---|
| 1 | The tenant's own Supabase project (Ask Paul's vector DB) | `supabaseRegionFor()` in `lib/regions.ts`, used by `lib/provisioning.ts` |
| 2 | The traceability instance's SQLite — **one Fly app per region**, own volume, own Litestream bucket | `traceApiUrlFor()`; `TRACE_API_URL` = us, `TRACE_API_URL_EU` = eu |
| 3 | LLM calls made for that tenant | *not yet implemented* — see the 0.4.0 changelog entry |

**It cannot be changed after provisioning.** Supabase cannot relocate a project and a Fly volume is
pinned to one region, so rewriting the value moves no data — it only points every reader at a region
that does not hold the tenant, while the console asserts a residency guarantee that is false. That is
worse than the original mistake. `PATCH /api/accounts/:id` therefore **refuses `region` with a 400**
rather than dropping it from `PATCHABLE` silently — the same treatment `account_name` gets, and for
the same reason. Moving a tenant is a create → migrate → verify → delete, and that process writes the
new value at the end.

Why the guard rails are what they are: a tenant provisioned in the wrong region works perfectly, a
tenant looked up in the wrong traceability instance simply appears not to exist, and a US LLM call
for an EU tenant returns a normal answer. **No error path surfaces a residency mistake.** Hence: no
fallback between regions anywhere in `lib/trace.ts`; a present-but-unknown value is a 400 rather than
being coerced to `us` (`parseRegion` vs `coerceRegion`); and `upsertTraceModules` refuses outright
when a tenant's existing instance disagrees with the region master records.

Every pre-existing row is `us`, which is a statement of fact rather than a default: provisioning has
always used `SUPABASE_PROJECT_REGION` (default `us-east-1`) and the only traceability instance runs
in Fly `iad`.

### ⚠️ Five columns are NOT NULL with no default

Inherited from QMS, and not obvious from the app's own code because until 0.3.0 every insert came
from the provisioning job, which fills all of them from the Supabase project it has just created:

```
account_name            text  not null
db_type                 text  not null
db_name                 text  not null
db_user                 text  not null
db_password_encrypted   text  not null
```

`id` is `not null` too but defaults to `gen_random_uuid()`, so it can be omitted. **Everything
else on `accounts` is nullable.**

Omitting any of the four `db_*` columns fails with PostgREST `23502`
(`not_null_violation`) — and the error surfaces as a bare tuple of nulls in `details`, with the
`message` naming the actual column often truncated by whatever renders it. That cost a release
(0.3.0 → 0.3.1).

An account with **no** database — the normal case since 0.3.0, because only Ask Paul needs one —
writes empty strings into all four. Empty already means "not configured" everywhere in this
codebase (`orcanosTestLogin` answers `{success: null}` on an empty secret, rendered as a neutral
note). Making them nullable is the cleaner fix and requires QMS to agree that null is legal there,
since it reads the same table.

To re-check this list against the live database rather than trusting this file:

```sql
select column_name, is_nullable, column_default
from information_schema.columns
where table_schema = 'public' and table_name = 'accounts'
order by ordinal_position;
```

## 3. `account_provisioning`

The one table this app owns. Full DDL and rationale in
`sql/001_account_provisioning.sql`; it is purely additive and touches nothing QMS
reads, so applying it cannot affect the running QMS.

```sql
create table if not exists account_provisioning (
  id                     uuid primary key default gen_random_uuid(),
  account_name           text not null,
  project_ref            text,          -- null until the Management API answers
  project_status         text,
  db_password_encrypted  text,          -- encrypted; cleared at `done`
  service_key_encrypted  text,          -- encrypted; cleared at `done`
  payload                jsonb,         -- create-form fields; passwords already ciphertext
  state                  text not null default 'creating_project',
  message                text,
  account_id             uuid references accounts(id) on delete set null,
  requested_by_email     text,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
```

Indexes on `state`, `created_at desc` and `account_name`.

`state` ∈ `creating_project` · `waiting_healthy` · `fetching_keys` ·
`running_schema` · `saving_account` · `done` · `error`. The transitions are
documented in [ARCHITECTURE.md §6](ARCHITECTURE.md#6-provisioning--the-one-significant-design-change);
the same literals are the `ProvisionState` union in `src/lib/types.ts`, so the
two must be changed together.

**Finding orphans.** A job that created a Supabase project but never produced an
account row is a project still being billed:

```sql
select id, account_name, project_ref, state, message, created_at
from   account_provisioning
where  project_ref is not null
  and  account_id  is null
order  by created_at desc;
```

De-provision the project in the Supabase dashboard, then delete the row. Run this
after any failed provisioning run.

## 4. `users` and `auth_methods`

`users` is global — one row per person across every account, keyed by email, with
`role` ∈ `admin` | `user`. This app reads `id, email, display_name, role,
auth_method, last_login_at` and writes `last_login_at` (and `display_name`
on sign-in). Sign-in **never inserts a row**: an identity with no existing `users` row
is refused rather than auto-provisioned. The **Staff** page (1.9.0, `lib/staff.ts`) is the only
writer of rows: it inserts `{email, display_name, auth_method: 'orcanos', role: 'admin',
orcanos_user_name}` (shape verified against the live table 2026-10-23), sets `role`/
`orcanos_user_name`/`display_name`, and clears `orcanos_account` when the username changes. It
never deletes — removal is `role = 'user'`.

**`orcanos_user_name` / `orcanos_account`** (`sql/002_orcanos_identity.sql`) are
the join key `POST /api/auth/local/login` uses to verify a password via
`QW_Login` instead of bcrypt — see CLAUDE.md "Orcanos sign-in". Unique on
`(orcanos_account, lower(orcanos_user_name))` where both are non-null.
`orcanos_user_name` is admin-set (the **Staff** page since 1.9.0); `orcanos_account` is
filled by the app itself on that row's first successful `QW_Login`.

**This app no longer reads `auth_methods` (1.18.0).** It is QMS's per-tenant table. Until 1.17.x
the console borrowed the `orcanosdemo` row (named by the `PLATFORM_ACCOUNT` env var, now removed),
tying the console's login to a customer tenant. The console's sign-in settings are now the
master `platform_settings` row **`console_auth`** (1.18.0, `lib/console-auth.ts`):

```json
{ "google":    { "enabled": true, "client_id": "…apps.googleusercontent.com", "secret_encrypted": "<AES-GCM>" },
  "office365": { "enabled": false, "client_id": "", "secret_encrypted": "<AES-GCM>", "tenant": "common" },
  "local":     { "enabled": true, "password_policy": { "min_length": 8, … } } }
```

Seeded 2026-12-12 from the `orcanosdemo` row (Google client id given its missing `.com`). Secrets
are encrypted with `ENCRYPTION_KEY` (unlike `auth_methods`, which holds them in plain text); only
`client_id` / `tenant` reach the browser. No row → `GET /api/auth/config` answers 404 and the login
screen offers nothing. No screen edits it yet — change it through the Management API / SQL editor,
encrypting a new secret with `encryptSecret`. The `orcanosdemo` `auth_methods` row is untouched and
still serves QMS.

## 5. Cost and audit

**`account_usage_logs`** — the master-DB mirror of per-tenant `usage_logs`, written
by the QMS backend (QMS `SCHEMA.md` §18). Read-only here. Two figures come from
it and they are not the same number:

| Figure | Source | Scope |
|---|---|---|
| List column | `account_cost_totals()` RPC | Lifetime |
| Billing modal totals | `account_usage_logs` rows for one account | **Page**, not lifetime |

The page-total behaviour was always true in QMS; the modal now says so.

**`security_audit_log`** — shared with QMS, so the two apps produce one continuous
trail (ISO 27001:2022 A.8.15 / A.8.16). Writes are best-effort and non-blocking:
a logging failure must never break the request it describes.

**The table was created on 2026-08-29** and the trail starts there — see
[SECURITY.md §8.1](SECURITY.md#81--the-trail-begins-2026-08-29). Nothing before
that date was ever written.

Events this app writes:

| Event | Where |
|---|---|
| `login_succeeded`, `login_failed`, `login_denied` | `lib/login.ts`, the three auth routes |
| `logout` | `/api/auth/logout` |
| `account_provisioning_started` | `POST /api/accounts` |
| `account_created`, `account_provisioning_retried`, `account_provisioning_failed` | `POST /api/accounts/provision/[jobId]` |
| `account_updated`, `account_deleted` | `PATCH`/`DELETE /api/accounts/[id]` |
| `account_purged` | `POST /api/accounts/delete` — full delete, `detail.steps` lists what was removed |
| `account_module_changed` | `PUT /api/accounts/modules` |
| `trace_account_created`, `trace_account_updated`, `trace_account_deleted` | `/api/accounts/trace/[tenant]` |
| `trace_ai_config_changed` | `POST /api/accounts/trace/[tenant]/ai-config` |
| **Credential *use*, not change** — see [SECURITY.md §8.2](SECURITY.md#82-what-is-recorded) | |
| `orcanos_login_tested` | `POST /api/orcanos/test-login` — decrypts the saved Orcanos password when none is typed |
| `account_credentials_tested` | `POST /api/accounts/[id]/test-connections` (stored, decrypted) and `POST /api/accounts/test-connection` (`stored: false`, typed) |
| `trace_ai_key_tested` | `POST /api/accounts/trace/[tenant]/ai-config/test` — uses the tenant's stored AI key when the field is blank |
| `iso27001_control_resolved` | `PATCH /api/iso27001/[id]` — group *Compliance* |

Grouping for the Audit log page's filter is defined in `lib/audit-events.ts`,
which also covers the event types QMS writes to this same table.

## 6. `sql/bootstrap_new_account.sql`

The per-account schema applied to every newly provisioned tenant database.

**Generated — never edit it by hand.** Since 1.1.1 it is a snapshot of the
**schema-master account, `orca60`**, written by `scripts/snapshot-bootstrap.mjs`
(`node --env-file=.env.local scripts/snapshot-bootstrap.mjs`), which reads orca60's
live database through the Management API and emits:

- every `public` table, sequence, constraint, FK, index, function, trigger, RLS flag
  and policy (the `v1_*` pre-510(k)-rename leftovers are skipped);
- reference rows: `standards`, `standard_sections`, `predefined_questions`,
  `rag_settings`, `account_skills`, `account_section_keywords`, `settings_510k`
  (with `default_repository_ids`/`fda_identifiers` blanked), `settings_mdsap`;
- orca60's `schema_migrations` rows, so QMS `scripts/run_missing_migrations.py`
  treats a new database as being at the same migration and applies only later ones.

Not copied: `agent_definitions` (QMS seeds the shipped library on first run from
`agent_catalog.py`; orca60's rows carry its own project ids and test agents), and all
tenant content — documents, chunks, conversations, runs, proposals, dossiers, `sop_rules`.

**Why.** Until 1.1.1 this was a hand copy of the QMS file frozen on 2026-08-28, so
every new account missed QMS migrations `010`–`041` (agents, proposals, 510(k), DHF,
RLS, MDSAP) until the next QMS deploy ran the migration runner on it — and that
runner, finding no ledger, replayed every migration from `003`.

**Keeping it current.** A QMS per-account migration lands in orca60 first (the runner
applies it on QMS deploy); then regenerate this file and ship. If that step is missed,
`saving_account` compares the new database's ledger with orca60's and the job's final
message names the missing migrations and the command that closes the gap
(`schemaDriftNote`, non-fatal).

It must ship with the deployment — `running_schema` reads it from
`process.cwd()/sql/` (pinned in `outputFileTracingIncludes`).

Note what a fresh tenant DB does *not* contain: there is no `users` table and no
FK to one. Owner columns (`repositories.owner_id`, `documents.owner_id`,
`conversations.user_id`, `usage_logs.user_id`, `repository_members.user_id`) are
plain `bigint` holding the master `users.id`. See QMS `SCHEMA.md` §17.

## 7. Migrations

Run once each, by hand, through the Supabase Management API `database/query` route (see
[CLAUDE.md](CLAUDE.md) → *Current state*). Every file is `if not exists` and safe to re-run.

| File | State in master |
|---|---|
| `sql/001_account_provisioning.sql` | applied 2026-08-29 |
| `sql/002_orcanos_identity.sql` | applied 2026-08-29 |
| `sql/003_account_region.sql` | applied 2026-09-10 |
| `sql/004_account_name_unique.sql` | ⚠️ **outstanding** |
| `sql/005_iso27001_controls.sql` | applied 2026-09-16 |
| `sql/006_iso27001_history.sql` | applied 2026-09-16 |
| `sql/007_regulatory_modules.sql` | applied to master 2026-10-13 (the Standards switch worked in the console for orca60) |

There is no migration runner here — unlike quiz-management's ledger-backed
GitHub Actions runner. Revisit that before the next one; five hand-run files with two
forgotten is the argument.

Account creation fails with a clear message until `001` is applied. `POST /api/auth/local/login`
500s on every attempt until `002` is applied (the columns it filters on don't exist). A rollback is
commented at the bottom of each file.

After a **master restore** ([docs/compliance/DISASTER_RECOVERY.md §5.2](docs/compliance/DISASTER_RECOVERY.md#52-master-data-corruption-bad-migration-or-accidental-delete)),
re-run every file applied after the backup's timestamp.

## 8. `iso27001_controls`

**Owned by this app** — `sql/005_iso27001_controls.sql`. ISO/IEC 27001:2022 Annex A status per
*internal system* (not per customer), seeded from the `compliance-audit` skill's ledger. How the
screen uses it: [docs/compliance/ISO27001.md §5](docs/compliance/ISO27001.md#5-the-iso-27001-audit-screen).

| Column | Type | Written by | Notes |
|---|---|---|---|
| `id` | uuid pk | default | |
| `system_name` | text not null | seed | Key from `lib/iso27001-systems.ts`, e.g. `orcanos-qms` |
| `control_id` | text not null | seed | `A.5.1` … `A.8.34`. **Sorts lexically in PostgREST** — the route re-sorts numerically |
| `title`, `theme` | text not null | seed | Theme: Organizational / People / Physical / Technological |
| `status` | text not null | seed / import **only** | pass · partial · fail · blocked · not_applicable. Never written by the app |
| `check_ids` | jsonb `[]` | seed | Skill check ids behind the status |
| `evidence` | text | seed | Automated finding text |
| `last_checked` | date | seed | |
| `resolved` | bool not null default false | `PATCH /api/iso27001/[id]` | |
| `resolution_answer` | text | PATCH | Required on resolve |
| `resolution_evidence_link` | text | PATCH | http(s) only |
| `resolved_status` | text | PATCH | Operator's asserted status, independent of `status` |
| `resolved_by` | bigint | PATCH | master `users.id`, no FK |
| `resolved_at`, `created_at`, `updated_at` | timestamptz | PATCH / default | |

Unique on `(system_name, control_id)`; index on `(system_name, status)`. This is the **current**
view only. Newer runs arrive through `POST /api/iso27001/runs`, which upserts the automated columns
(`title`, `theme`, `status`, `check_ids`, `evidence`, `last_checked`) on that unique index and sends
no resolution column. The `resolution_*`/`resolved*` columns mirror the latest entry of
`iso27001_control_notes`.

## 9. ISO 27001 history — `iso27001_audit_runs`, `iso27001_run_controls`, `iso27001_control_notes`

**Owned by this app** — `sql/006_iso27001_history.sql`. Nothing in the app updates or deletes a row
in any of the three.

| Table | One row per | Key columns |
|---|---|---|
| `iso27001_audit_runs` | imported skill run, per system | `id` uuid pk · `system_name` · `framework` · `run_date` date (ledger `last_run`) · `source` `seed`/`import` · `imported_by` (users.id, no FK), `imported_by_email` · `control_count` · `summary` jsonb `{status: n}` · `created_at`. Index `(system_name, run_date desc, created_at desc)` |
| `iso27001_run_controls` | control in a run | pk `(run_id, control_id)`, `run_id` FK → runs **on delete cascade** · `title`, `theme`, `status`, `check_ids`, `evidence` as that run saw them |
| `iso27001_control_notes` | save in the resolve dialog | `id` uuid pk · `system_name`, `control_id` (not the controls row id) · `run_id` FK → runs on delete set null (current run when written) · `answer` not null · `evidence_link` · `asserted_status` · `resolved` bool · `author_id`, `author_email` · `created_at`. Index `(system_name, control_id, created_at desc)` |

Backfill: 005's `orcanos-qms` seed becomes a `source='seed'` run, and any existing resolution its
first note. The rollback at the bottom of the file drops all three — export first.

## 10. `platform_settings` (sql/008)

`key text primary key, value jsonb, updated_at, updated_by`. RLS on, service role only. Keys in use:

| Key | Value | Written by | Read by |
|---|---|---|---|
| `credits` | `{"credits_per_usd": 100, "markup": 1.0}` | `/credits` (`api/settings/credits`) | this app, Ask Paul (`credit_settings()`, 30 s cache) |
| `credit_limits` (1.12.0) | `{"day": 1000, "week": 3000, "month": 10000}` — credits, 0 = no limit | `/credits` *Default credit limits* (`api/settings/credit-limits`) | this app, Ask Paul + traceability (`credit_limits.py`, 30 s cache; missing row = these defaults) |
| `credit_limits:<tenant lower-cased>` (1.12.0) | same shape — one account's own limits | account window *Credit limits* (`api/accounts/credit-limits`); deleted by the default-change dialog for ticked accounts | same |
| `trace_environments` (1.13.0) | `{"active": "fly"\|"aws_staging"\|"aws_prod", "envs": {<key>: {label, db: "sqlite"\|"postgres", note, regions: {us, eu: {api_url, app_url, admin_password_enc}}}}}` — `admin_password_enc` is AES-GCM (`lib/crypto.ts`), never returned | `/environment` (`api/settings/trace-environment`) | this app only — every traceability call (`lib/trace-env.ts`, 15 s cache). No row = Fly from the `TRACE_*` env vars |
| `account_kind:<tenant lower-cased>` (1.11.0) | `{"kind": "customer" \| "partner" \| "demo" \| "sandbox"}` | Accounts grid *Type* (`api/accounts/kind`) | this app only — Accounts and Usage filters |

**`account_kind:*` — one row per tenant, absence = Customer.** Keyed on the tenant (`kindKeyOf`:
tenant, else lower-cased account name), never the master uuid, because most accounts are
traceability-only and Usage only knows the tenant. Like every `account_name`-style key here there
is **no FK**: renaming a tenant orphans its row and the account reads as Customer again; deleting
an account leaves the row behind (harmless). It is a label — nothing gates on it.

**`credit_limits:*` — one row per tenant, absence = follows `credit_limits`.** Same tenant key and the
same no-FK caveat as `account_kind:*`, but this one **gates AI**: a renamed tenant silently falls back to
the default limits. Ask Paul and traceability read both keys in one quoted `in.(…)` query (PostgREST
treats `, . : ( )` in an unquoted in-list as syntax).
