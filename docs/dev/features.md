# Feature notes — credits, credit limits, account type, security, presentations, links, Jira

> Moved verbatim out of `CLAUDE.md` on 2026-12-16 to save tokens (CLAUDE.md loads into every chat; this file loads only when read). Still the source of truth for its topic.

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
**Opens on** (1.18.1, documented 1.21.2): when making a link, a select picks the presentation it lands on (default the
index). Sent as `start_deck` → trace `deck_links.start_deck`; `/d/<code>` redirects there, or to the index when that deck is
no longer served; the link still opens every deck. Choices = trace's `decks` list minus `presentations`; no `decks`
(older trace) = select hidden. Last choice per browser (`localStorage` `deckLinks.startDeck`); audited in
`presentation_link_created.start_deck`. Not changeable afterwards (make a new link). Validation URS-926 / SRS-926.1 /
VER-926.1 (Orcanos 112146–112148).
**Where they are from** (1.21.0): a *From* column on the links list and on *Who opened it* = the distinct `deck_events.country`
codes per link (trace `countries`), shown as names by `lib/country.ts`. Country only; history included; older trace → —.
Validation URS-925 / SRS-925.1 / VER-925.1 (Orcanos 112143–112145). **Not seen in a browser yet**: needs the traceability
commit with `countries` deployed (until then *From* shows —).
**E-mail sent** column (1.21.1): last `emailed_at` + `emailed_to` from trace (only the last send is kept), else *Not sent*.
**Send by e-mail** (1.20.0, 2026-12-16): *E-mail* on an active row → To + optional message → `action: 'send'` →
`sendDeckLink` → trace `POST /api/admin/deck-links/{id}/send`. Mail goes through **traceability's** SMTP (this app
has none); Reply-To + Cc = the staff member. Button only when the trace list says `mail_on`. Audited
`presentation_link_emailed`. The e-mail: subject *Your Orcanos presentations link*, "Hello <first name>," (composer field, prefilled from the
row's `greeting_name` = first word of the Request access name, else of the link name), the typed message, an *Open the
presentations* button, the expiry, "Best regards, Orcanos Team" — never the staff member's name, no "don't forward"
line (1.20.1, user).
The *E-mail* window (1.20.2) shows the whole e-mail as sent: To / Cc / Subject, then the body with *Hello* and the
message editable in place. Its fixed text copies trace `deck_links._link_email` (`LINK_MAIL_SUBJECT`, `linkValidity()`
= UTC `%d %b %Y`) — **change the e-mail there and the preview here together.** To = last e-mailed address → the
access request's `request_email` (trace) → an address inside the link name.
Validation: traceability URS-923 / SRS-923.1 / VER-923.1.

**Local dev:** `.env.local` `TRACE_API_URL` / `TRACE_ADMIN_PASSWORD` feed the *Fly.io + SQLite* environment. Pointed at
the local trace (`http://127.0.0.1:8010`), the password must equal `traceability-matrix/src/backend/.env`
`ADMIN_PASSWORD`, or Presentations says *"The US admin password … was rejected"*. The production password is only in
Vercel / Fly, so a local console pointed at `https://traceability.orcanos.ai` fails the same way — make real links on
https://accounts.orcanos.ai. A link made locally points at the local trace and opens nothing for a customer.
An **empty** Presentations screen on localhost (*No links yet* / *No views in this period yet*, no red error) is not a
bug: the console reached the local trace and read its own SQLite, which has no links or deck views. A wrong URL or
password shows an error instead. The Fly URL comes from the `trace_environments` setting first and `TRACE_API_URL`
only when that is blank (`lib/trace-env.ts`). `vercel env pull` does not help get the production values:
`TRACE_*` are *sensitive* in Vercel and pull as `""`. To read production data locally, set
`TRACE_API_URL=https://traceability.orcanos.ai` and paste the Fly `ADMIN_PASSWORD` by hand, then restart
`run_dev.bat`. From then on, every link created, cancelled or e-mailed locally, and every trace licence change, hits
production (2026-12-16).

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

