# Changelog index — account-management

One line per release, newest first. The long form is
[`CHANGELOG-v1.md`](CHANGELOG-v1.md) (v0.x: [`CHANGELOG-v0.md`](CHANGELOG-v0.md)); the short, user-facing list the app's own release-notes
modal renders is [`release_notes.json`](../../release_notes.json).

`CLAUDE.md` deliberately carries **none** of this — only the open release and the traps. Since 2026-12-16 one row =
one **release** (open-release model, as traceability-matrix): `tools/add_changelog.py` adds or extends the open version's
row; `tools/open_next_release.py` opens the next patch after each deploy.

| Version | Date | Summary |
|---|---|---|
| `1.21.2` | 2026-12-16 | **Docs: presentation links *Opens on*** — features.md, validation URS/SRS/VER-926 (Orcanos 112146–112148). No code change.; **Process:** open-release model, `tools/add_changelog.py`, `tools/open_next_release.py` (deploy.bat) |
| `1.21.1` | 2026-12-16 | **Personal links: *E-mail sent* column** (last send date + address, or Not sent). |
| `1.21.0` | 2026-12-16 | **Presentations show where each person is from** — *From* column (countries) on personal links and *Who opened it*; needs traceability with `countries`. |
| `1.20.3` | 2026-12-16 | **Console access documented and tested** — `npm test` (node:test) checks screen levels, page guards and every route level (VER-924.1); URS/SRS/VER-924 in traceability-matrix `validation/`, synced to Orcanos. |
| `1.20.2` | 2026-12-16 | **E-mail a link opens a window with the full e-mail, filled in** (envelope + formatted body; name and message editable). |
| `1.20.1` | 2026-12-16 | **Link e-mail: "Hello <first name>,", signed Orcanos Team, "please don't forward it" removed**; validation URS/SRS/VER-923 synced to Orcanos; local-dev trace password trap documented. |
| `1.20.0` | 2026-12-16 | **Send a presentation link by e-mail** — *E-mail* on each active link (composer: To + message); sent by traceability's mailer (`POST /api/admin/deck-links/{id}/send`, traceability 6.2.6), Reply-To + Cc = me; audited `presentation_link_emailed`. |
| `1.19.0` | 2026-12-15 | **Limited staff see every screen** — `SCREEN_ACCESS` (`lib/console-access-key.ts`) drives nav + page guards (`requireConsolePage`); reads at View, writes at Change, deck links at any level; Staff / Credits / Environment stay Admin. |
| `1.18.1` | 2026-12-15 | **Presentation links open on a chosen presentation** — *Opens on* picker on Personal links; stored on the trace link (`start_deck`, traceability-matrix deck_links.py), `/d/<code>` lands there, index still reachable. |
| `1.18.0` | 2026-12-12 | **Console sign-in settings in master `platform_settings.console_auth`** — not borrowed from `orcanosdemo`; `PLATFORM_ACCOUNT` removed; Google client id fixed. (+ Security page, parallel chat) |
| `1.17.2` | 2026-12-12 | **Google sign-in for Orcanos-registered staff** — case-insensitive email match; Google no longer overwrites the Orcanos admin answer. |
| `1.17.1` | 2026-12-11 | **Modules popover fix + ALM group** — switch now before its own name (Risk's switch sat beside "Defects"); ALM = Traceability, Risk, Defects. |
| `1.17.0` | 2026-12-11 | **Defects licence switch** (`allow_defects`, traceability-matrix 6.2.0): module pill *Defects* (QMS row, after Risk) + tick on the Traceability panel (after Risk Management); opt-in, `supportsDefects` → 409 / hint on an instance without the column. |
| `1.16.1` | 2026-12-11 | **Modules popover grouped by type** — Platform / QMS / Integrations / Regulatory rows, four switches across, no scrolling. |
| `1.16.0` | 2026-12-09 | **Presentations: personal links** — one link per person opens every deck for the days chosen (Never for your own); copy, extend, cancel, see what was read; statistics name who opened each deck (2026-12-10). Needs traceability-matrix 6.1.2. |
| `1.15.4` | 2026-12-09 | **Sticky layout** — the sidebar stays put; the Accounts grid scrolls in its card with a sticky header and Total row. |
| `1.15.3` | 2026-12-07 | **Account window scroll** — the scroll moved to a div around the read-only fieldset (Chrome does not pass a flex height limit through `<fieldset>`; 1.15.2's fix did nothing). |
| `1.15.2` | 2026-12-07 | **Account window layout** — tab bodies scroll inside the window again (the 1.15.0 read-only fieldset broke the flex height chain); no scrollbar under the tabs; Ask Paul *Active* checkbox no longer drawn in a pill (`.acl-switch` name clash → `.acl-active-check`). |
| `1.15.1` | 2026-12-06 | **Staff permissions** — Orcanos admin (`Is_admin` at sign-in) = full access; anyone else gets View / Change / Create / Ask Paul ticked on the Staff screen (`platform_settings` `console_access:<id>`, `console_admin:<id>`); below full only *Accounts*; routes use `requireAccess` (404 none / 403 too low). |
| `1.15.0` | 2026-12-06 | **Console access levels** — Staff screen gives Admin or View / Change / Create / Ask Paul (nested, one level in `platform_settings` `console_access:<id>`); below Admin only *Accounts*; routes use `requireAccess` (404 none / 403 too low). |
| `1.14.0` | 2026-11-26 | **Asset Management licence switch** (`allow_assets`, traceability-matrix 5.1.0): module pill *Asset Management* + tick on the Traceability panel (Modules, after Supplier Portal); opt-in, `supportsAssets` → 409 / hint on an instance without the column. |
| `1.13.1` | 2026-11-18 | AWS defaults under `/traceability`, Staging EU-only (+ create guard for both regions), detailed *Test connection* errors, trimmed passwords, full-width inputs. |
| `1.13.0` | 2026-11-18 | **Traceability environment switch** (`/environment`): Fly.io + SQLite / AWS Staging + PostgreSQL / AWS Production + PostgreSQL, URLs + encrypted admin passwords per region in master `platform_settings` `trace_environments`; one active for everyone; *Test connection*; sidebar banner. |
| `1.12.0` | 2026-11-13 | **AI credit limits**: default daily/weekly/monthly limits on `/credits` (1,000 / 3,000 / 10,000), per-account own limits on the new *Credit limits* tab, override dialog on default change; enforced by Ask Paul + Traceability (combined usage). |
| `1.11.1` | 2026-11-13 | **Accounts list totals footer** — count of listed accounts (of all, when filtered), total spend and tokens. |
| `1.11.0` | 2026-11-13 | **Account type** (Customer / Partner / Demo / Sandbox) — *Type* column + filter on Accounts and Usage (master `platform_settings` `account_kind:<tenant>`, default Customer). Also ships the four entries below. |
| *in 1.11.0* | 2026-11-13 | **Home page licence switch** (`allow_home`, traceability-matrix 2026-11-13): module pill *Home page* + tick on the Traceability panel (Access); opt-in, 409 on an instance without the column. |
| *in 1.11.0* | 2026-11-12 | **Supplier Portal + Multi-language licence switches** (`allow_supplier_portal`, `allow_multi_language`, traceability-matrix 2026-11-12): module pills *Supplier Portal* + *Multi-language*, *Supplier Portal* tick (Modules) and *Multi-language* tick (Access); refuse (409) on an instance without the column, like Azure DevOps. No version bump yet. |
| *in 1.11.0* | 2026-11-09 | **Styled toolbar selects** on Usage and Presentations (`.acl-select`, traceability SBOM look). |
| *in 1.11.0* | 2026-11-09 | **Azure DevOps licence switch** (`allow_azure_devops`, traceability-matrix 2026-11-09): module pill *Azure DevOps* + *Integrations (Azure DevOps)* tick; refuses (409) on an instance without the column, like GitHub. No version bump yet. |
| `1.10.2` | 2026-11-09 | **Usage** page remembers region, period and open account across a refresh (was reset to US). |
| `1.10.1` | 2026-11-08 | Ask Paul tab: **Create Ask Paul database** now also for an existing account with no database (`POST /api/accounts/:id/provision-db`, attaches to the row). |
| `1.10.0` | 2026-11-06 | **Presentations** page: who opens the customer decks — views, visitors, time, per-slide drop-off, country, referrer, device, language, UTM link (trace `deck_events` via `/api/admin/decks/stats`). |
| `1.9.0` | 2026-10-23 | **Staff** page: add / re-username / remove (demote) / restore console staff — master `users` rows on the staff domain; no more SQL to give someone access. |
| `1.8.0` | 2026-10-21 | **Software BOM licence switch** (`allow_sbom`, traceability 4.30.0): module pill *SBOM* + *Software BOM (SBOM)* tick; counts as a reachable module; refuses (409) on an instance without the column. |
| `1.7.0` | 2026-10-16 | **GitHub licence switch** (`allow_github`, traceability 4.28.0): module pill *GitHub* + *Integrations (GitHub)* tick; refuses (409) on an instance without the column, like every opt-in licence. |
| `1.6.1` | 2026-10-16 | New accounts are created with 510(k), MDSAP and Standards **off** (`NEW_ACCOUNT_REGULATORY` written into the row); defaults for existing accounts unchanged. |
| `1.6.0` | 2026-10-15 | Integrations (Jira) licence (`account_access.allow_integrations`, traceability 4.25.0) — opt-in like Risk: list popover switch **Jira**, Traceability tab tick, Overview state. Refused with 409 on an older instance. Jira credentials stay per account in the trace app. |
| `1.5.0` | 2026-10-15 | **Credits** page: one platform-wide setting (credits per $1, markup) in master `platform_settings` (`sql/008`) that Ask Paul uses to show customers credits instead of $/tokens; Spend tab shows credits. |
| `1.4.2` | 2026-10-14 | Modules popover opens on the side with room and scrolls instead of running off the bottom of the screen. |
| `1.4.1` | 2026-10-13 | Ask Paul tab: **Create Ask Paul database** for traceability-only tenants (provisions in the tenant's region, keeps its licences); the open account window refreshes after a reload. |
| `1.4.0` | 2026-10-13 | Per-account show/hide for 510(k), MDSAP and Standards (`accounts.regulatory_modules`, `sql/007`). |
| `1.3.1` | 2026-10-12 | An account created without an Orcanos URL was listed twice (master row + its own trace row): `tenantOf` now falls back to the account name like `traceTenantForAccount`. |
| `1.3.0` | 2026-10-08 | Risk Management licence (`account_access.allow_risk`, traceability 4.12.0) — opt-in like Doc Review/BOM: list popover switch, Traceability tab tick, create form, Overview state. Refused with 409 on an older instance. |
| `1.2.0` | 2026-10-06 | Accounts list: module switches move into a popover (cell shows licensed modules only); Tenant column and *Trace only* badge removed; regions US/EU; Manage is a gear icon. |
| `1.1.1` | 2026-10-01 | The bootstrap is generated from orca60 (the schema master) by `scripts/snapshot-bootstrap.mjs` — new accounts were missing QMS migrations 010–041. Provisioning reports drift vs orca60's `schema_migrations`. |
| `1.1.0` | 2026-10-01 | Full account delete: Overview → *Delete this account…*, typed `DELETE`, `POST /api/accounts/delete` purges traceability, the Supabase project(s) and all master rows (audit log kept). Replaces the master-only delete on the Ask Paul tab. |
| `1.0.2` | 2026-10-01 | Create refuses a tenant already used by another master account, or already living in the other region's traceability instance — both rendered as a duplicate row. |
| `1.0.1` | 2026-10-01 | Create resumes a failed provisioning job for the same name (project made, no account) instead of asking Supabase for a duplicate project. |
| `1.0.0` | 2026-09-30 | Provisioning runs the bootstrap schema through the Management API `database/query` route (the IPv6-only direct host is gone from the path); failed jobs can be resumed with Retry. |
| `0.12.1` | 2026-09-25 | Non-admin Orcanos sign-in gets a clear 403 "Only Orcanos administrators can sign in" instead of "Invalid credentials". |
| `0.12.0` | 2026-09-25 | *Handbook* screen: the infrastructure deck served staff-only from `GET /api/handbook` and framed at `/handbook` (frame headers relaxed to same-origin for that one route). Handbook md + deck updated for everything shipped 09-10 → 09-25. |
| `0.11.0` | 2026-09-25 | Accounts list: per-row *Ask Paul ↗* and *Traceability ↗* links opening the product at the row's region (`APP_URLS` in `lib/regions.ts`). EU Ask Paul disabled — no deployment, no fallback to US. |
| `0.10.0` | 2026-09-24 | ISO 27001 screen: priority per open control (procedure = Low; security = Low–Critical by check and finding) and a recommendation per open check. Computed client-side from `check_ids` + evidence (`lib/iso27001-guidance.ts`); no migration. |
| `0.9.0` | 2026-09-16 | ISO 27001 screen: system selector (Ask Paul, Traceability), saved audit runs with per-run snapshots and change-vs-previous, ledger import, append-only answer history. `sql/006` applied 2026-09-16. `compliance-audit` skill moved into this repo. |
| `0.8.0` | 2026-09-16 | BOM module licence (`account_access.allow_bom`, traceability-matrix 3.46.0) — pill, Traceability-tab tick, create-form tick, overview state. Opt-in: absent reads as OFF, the inverse of every other module; writes refused on an instance without the column. |
| `0.7.0` | 2026-09-15 | New Disaster recovery screen — per-account Supabase PITR/backup status, read live from the Management API. Status only; no backup/restore pipeline exists yet to act on it. |
| `0.6.1` | 2026-09-10 | Account names are unique in the database (`lower(account_name)`, `sql/004` — **outstanding**), not only in the app's check-then-write; a create is refused while a job for that name is still provisioning; a job that loses the race fails with the orphaned Supabase project named. |
| `0.6.0` | 2026-09-10 | The account window re-cut into one tab per system — Overview, Orcanos, Traceability, Ask Paul, LLM, Spend. Ask Paul's licence, switch, database and delete are together at last; both AI configs and both spend ledgers are each on one tab; the region move and delete are collapsed. |
| `0.5.2` | 2026-09-10 | A region move streams its progress: the seven steps are shown before it is authorised and ticked off as the server passes them. NDJSON response — the verdict is the last line, not the HTTP status. |
| `0.5.1` | 2026-09-10 | The account window's tab strip no longer clipped by a tall tab body — the strip keeps its height and the body scrolls. |
| `0.5.0` | 2026-09-10 | One screen per account behind the account name; data region shown on the list with a conflict flag; move a customer between regions; delete needs `DELETE` typed. |
| `0.4.2` | 2026-09-10 | Each region's traceability instance has its own admin password (`TRACE_ADMIN_PASSWORD_EU`); a region counts as configured only with both a URL and its own password, and never falls back to the other's. |
| `0.4.1` | 2026-09-09 | The residency signpost is written to every region on account creation, so a customer opening the wrong region's address is redirected instead of told the account does not exist. Best-effort by design — it grants nothing. Data Region shown read-only in the editor. |
| `0.4.0` | 2026-09-09 | GDPR data residency: an account is created in a US or EU region, which decides where its Supabase project is provisioned and which of the two traceability instances holds it. Immutable after creation, and EU is refused until the EU instance exists. |
| `0.3.5` | 2026-09-05 | Mobile-friendly layout: hamburger drawer under 860px, stacked headers and toolbars, full-screen modals, horizontally scrolling tables, 16px inputs to stop iOS zoom-on-focus; the missing viewport meta added so the breakpoints actually fire on phones. |
| `0.3.4` | 2026-09-02 | The sign-in screen's Orcanos URL is shown disabled instead of typed; the remembered-server value is no longer read, so it cannot pin a stale server. |
| `0.3.3` | 2026-08-31 | A tenant with no traceability entry is no longer a dead end — the module pill creates one, and every new account gets one; the tenant a licence is keyed on is shown, and the guess flagged. |
| `0.3.2` | 2026-08-31 | Duplicate account names caught while typing; Ask Paul cannot be activated without a database on any of its four controls, and a database-less account starts inactive; modules ticked at creation no longer dropped by the provisioning path. |
| `0.3.1` | 2026-08-31 | Fixes 0.3.0: the no-database insert omitted four NOT NULL columns and was rejected outright. |
| `0.3.0` | 2026-08-31 | Accounts can be created without a database, licensing modules directly; provisioning is opt-in after it was found unable to work from Vercel at all. |
| `0.2.9` | 2026-08-29 | Version shown in the sidebar footer, opening release notes; history moved out of CLAUDE.md into this changelog. |
| `0.2.8` | 2026-08-29 | Sign-in URLs restricted to `orcanos.com` by default; the platform admin row's leftover test identity fixed. |
| `0.2.7` | 2026-08-29 | Free-text Orcanos URL on the login screen, `ORCANOS_LOGIN_URL` default, richer login audit detail. |
| `0.2.6` | 2026-08-29 | Sign in by Orcanos user name as well as email; show/hide password. |
| `0.2.5` | 2026-08-29 | Microsoft sign-in withdrawn in code (finding A-1). |
| `0.2.4` | 2026-08-29 | Status column removed; the Ask Paul pill writes both halves of the switch. |
| `0.2.3` | 2026-08-29 | Security audit and three fixes: SSRF spellings, security headers, `email_verified`. |
| `0.2.2` | 2026-08-29 | Orcanos mark on the sidebar brand and login card. |
| `0.2.1` | 2026-08-29 | QMS AI pill became Ask Paul and reads the real licence column. |
| `0.2.0` | 2026-08-28 | Orcanos-backed sign-in via `QW_Login`; tenant pin corrected. |
| `0.1.1` | 2026-08-28 | First live run against the master database; Google sign-in fixed. |
