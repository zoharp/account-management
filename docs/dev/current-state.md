# Current state — what is verified, applied migrations, history of the sign-in fixes and the account rename

> Moved verbatim out of `CLAUDE.md` on 2026-12-16 to save tokens (CLAUDE.md loads into every chat; this file loads only when read). Still the source of truth for its topic.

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

