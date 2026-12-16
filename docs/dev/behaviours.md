# Non-obvious behaviour worth preserving (numbered 1–15; CLAUDE.md refers to these numbers)

> Moved verbatim out of `CLAUDE.md` on 2026-12-16 to save tokens (CLAUDE.md loads into every chat; this file loads only when read). Still the source of truth for its topic.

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

