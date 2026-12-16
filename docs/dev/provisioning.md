# Provisioning — the resumable job

> Moved verbatim out of `CLAUDE.md` on 2026-12-16 to save tokens (CLAUDE.md loads into every chat; this file loads only when read). Still the source of truth for its topic.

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

