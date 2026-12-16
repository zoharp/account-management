# Data residency (accounts.region) and the Traceability environment (Fly / AWS)

> Moved verbatim out of `CLAUDE.md` on 2026-12-16 to save tokens (CLAUDE.md loads into every chat; this file loads only when read). Still the source of truth for its topic.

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

