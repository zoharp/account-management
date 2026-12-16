# Changelog — account-management v1.x

Long-form release history. The short, user-facing list is
[`release_notes.json`](../../release_notes.json), which is what the app's release-notes modal
renders; the one-line index is [README.md](README.md). v0.x history is in
[`CHANGELOG-v0.md`](CHANGELOG-v0.md).

Newest first.

---

## Process: open-release model + add_changelog.py (as traceability-matrix) (in 1.21.2, 2026-12-16)
User: "change documentation practice … follow [traceability-matrix], it is more efficient now". Releases are no longer one version per change: changes collect in the **open release** (`release_notes.json[0]`), added by `tools/add_changelog.py` (changelog `##` entry, README index row, optional release note) without reading the files. `deploy.bat` runs `tools/open_next_release.py` after a successful push, which opens the next patch (release_notes.json, package.json, CLAUDE.md line, a line here) and commits it locally. "Document" = checklist brief → one Sonnet agent → compare (CLAUDE.md). Internal only, no release note.

**1.21.2** (2026-12-16) — **Documented: presentation links *Opens on* (1.18.1).** No code change. `docs/dev/features.md`
→ *Presentation links* now describes it (the CLAUDE.md line from 1.18.1 was lost in the CLAUDE.md split). Validation
URS-926 / SRS-926.1 / VER-926.1 in traceability-matrix `validation/`, synced to Orcanos (112146–112148); VER-926.1 runs
`test_start_deck_link_opens_that_deck` + `test_start_deck_unknown_or_missing_falls_back_to_viewer`. Trace side recorded in
traceability-matrix CHANGELOG-v6 (in 6.2.6), `design/docs/API.md`, `marketing/presentations/README.md` and the
`deck-links` skill.

---

**1.21.1** (2026-12-16) — **Personal links: E-mail sent column.** User: "if email sent - add to the grid email sent and date sent".

- `DeckLinks.tsx`: new *E-mail sent* column after *Expires*: "✓ Sent <date>" + "to <address>", else "Not sent". The
  same data (`emailed_to` / `emailed_at`, trace 2026-12-16+) was a grey "· e-mailed to …" note under the name; that
  note is removed. Only the **last** send is stored by trace, so a re-send replaces the date.

---

**1.21.0** (2026-12-16) — **Presentations: where each person is from.** User: "so i see who are the customers / prospects open the ppt - where they are from".

- New **From** column in *Personal links* (`DeckLinks.tsx`) and in a deck's *Who opened it* (`PresentationsClient.tsx`):
  the countries a link was opened from, as names (`lib/country.ts`, `Intl.DisplayNames`; "DE" → Germany).
- Data: trace already stored an ISO `country` on every `deck_events` row (offline DB-IP lookup, no outside call), so
  history is included. Trace now sends `countries` (list) on each `GET /api/admin/deck-links` row and `countries`
  (comma string) on each `by_viewer` row of `GET /api/admin/decks/stats?deck=`. An older trace build sends neither → "—".
- Country only, not city: `deck_events` has no city column (the city file is used by website analytics only).
- Test: `tests/country.test.mjs` (codes → names, duplicates, junk → empty); trace `test_countries_per_link_and_per_viewer`.
- Validation: URS-925 / SRS-925.1 / VER-925.1 in traceability-matrix `validation/` (module CMP), synced to Orcanos
  112143–112145; VER-925.1 automates both tests.

---

**1.20.3** (2026-12-16) — **Console access (1.19.0) documented and tested.** User: "document".

- **First automated test suite:** `npm test` → `node --test tests/*.test.mjs`, no new dependency (Node 24
  imports `lib/console-access-key.ts` directly). `tests/console-access.test.mjs`, 6 tests: Staff / Credits /
  Environment need Admin and the other ten screens View; every limited level reaches the same ten; levels nested;
  every `src/app/<screen>/page.tsx` calls `requireConsolePage('<screen>')`; the guard of every handler behind the
  opened screens (reads View, notices + ISO 27001 writes Change, presentation links View); Staff, Credits,
  credit-limit defaults, Environment test, delete and move all `requirePlatformStaff()`. A new screen or route that
  forgets its level now fails `npm test`.
- **Validation:** URS-924 / SRS-924.1 / VER-924.1 in traceability-matrix `validation/` (module CMP), synced to
  Orcanos (112140–112142, linked). VER-924.1 = this test file. No validation test (VT) yet — same as URS-923.
- **Docs:** TESTING.md (suite, §3 item 10 with the browser check still to do, §9), CLAUDE.md testing step 1.
- The Staff screen's description of the levels (written in 1.19.0) is listed in the release notes here, since
  1.19.0's notes only covered the screens.
- Not done: a browser check as a View / Change person (TESTING.md §3 item 10); no user manual or GitBook exists
  for this internal console; no customer deck describes it.

---

**Internal** (2026-12-16) — **Token saving: CLAUDE.md 61 → 11 KB; heavy connectors off in every project.**
User: "look at the documentation about saving tokens (traceability `design/docs/TOKEN_SAVING.html`) — do improvements".
No app change, no version bump.

- `CLAUDE.md` (loaded into every chat, ~15K → ~3K tokens): every rule and trap kept as one line with a link; the long
  sections moved **word for word** to `docs/dev/` — `current-state.md`, `architecture.md`, `auth.md`,
  `provisioning.md`, `regions.md`, `behaviours.md` (the numbered B1–B15), `features.md`. New rule at its top: a new
  rule or trap = one line in CLAUDE.md + the detail in its topic file. No link pointed into the removed sections.
- Outside the repo: the claude.ai connectors Apollo, Lusha, Vibe Prospecting, Google Drive and Claude Docs disabled in
  all 29 projects (`disabledMcpServers`, `~/.claude.json`); the global `sqlserver-dba` skill (same as the plugin copy)
  moved to `~/.claude/skills-archive/` — `markdown-to-docx` kept, its global copy has `scripts/` the plugin lacks.
- Recorded in `docs/platform/ORCANOS_AI_INFRASTRUCTURE.md` §17.1 and traceability `TOKEN_SAVING.html`.
- Left for its own chat (user): Orcanos QMS `CLAUDE.md`, 165 KB (~41K tokens per chat).

---

**1.20.2** (2026-12-16) — **E-mail a link: a window with the full e-mail, filled in.**
User: "when I click E-mail, open an e-mail input screen, filled by default with the details you send when I share a
link (formatted, etc.)". Before, E-mail opened a small form above the table (easy to miss when scrolled down) with
only To, a greeting name and an empty message box.

- `DeckLinks.tsx`: the composer is now a modal (`acl-overlay` / `acl-modal`). Envelope: To (prefilled with the last
  address the link was e-mailed to, or the request's address), Cc = you, Subject. Body is drawn like the sent mail:
  *Hello [name],* (editable), the optional message (editable), "Here is your personal link to the Orcanos
  presentations. It is valid until DD Mon YYYY.", the purple *Open the presentations* button, "Or copy this address:
  <url>", "Best regards, Orcanos Team".
- The fixed text is a copy of traceability `deck_links._link_email` (`LINK_MAIL_SUBJECT`, `linkValidity()` uses UTC
  and `%d %b %Y` like the server). Change one, change the other. No traceability change; the request body is
  unchanged (`to`, `greeting_name`, `message`).
- To defaults to the last address the link was e-mailed to, else the requester's address when the link answered an
  access request (traceability now sends `request_email` on every link, from `deck_access_requests.link_id`; user:
  "put the email of the requester"), else the address inside the link name (`emailIn`, e.g.
  a link named `michael.hammond@ge.com` or `John (john@acme.com)`); the greeting, when trace gives none (a name that
  is only an address), comes from it too (`firstNameOfEmail`: `michael.hammond@…` → "Michael"). User: "if To is empty,
  will it be sent to Michael?" — the subtitle now reads *Link made for: …* and an empty To says nothing is sent
  until an address is typed (Send stays disabled).
- **Validation:** URS-923 / SRS-923.1 v1.2 and VER-923.1 (step 9: `request_email`) in traceability-matrix
  `validation/`, synced to Orcanos (112137–112139). The window itself has no automated test; checked by build only.
- Docs: `docs/dev/features.md` now explains why Presentations is empty on localhost. The console read the local
  trace's own empty SQLite; that is not an error. It also covers how to point local dev at production: the URL, and
  the password pasted by hand, because `vercel env pull` returns the sensitive `TRACE_*` values as `""`. It warns
  that local writes then go to production. No code change.

---

**1.20.1** (2026-12-16) — **Link e-mail: "Hello <first name>,", signed Orcanos Team, no "please don't forward it".**
User, after the first test mail: "remove this — The link is for you — please don't forward it", then "hello [name] — take
the first word from the name the person filled; sign as Orcanos team and not Zohar".

- Removed the don't-forward line from the e-mail (traceability `deck_links._link_email`, HTML and text) and from the
  hint under the send form.
- Greeting: the composer has a *Hello [name],* field, prefilled from the link row's `greeting_name` (traceability: first
  word of the Request access name when the link answers a request, else of the link name; empty for an address). Sent
  as `greeting_name`; the typed message follows the greeting instead of replacing it.
- Signature is always "Orcanos Team" (traceability `SIGNATURE`); `by_name` is no longer sent. Reply-To + Cc stay the
  staff member's address.

- **Validation:** URS-923 / SRS-923.1 / VER-923.1 in traceability-matrix `validation/` (module CMP), synced to Orcanos
  (112137–112139); VER-923.1 = `tests/test_deck_links.py::test_send_link_by_email`.
- **Local dev trap found while testing:** the local console's `.env.local` pointed at the local trace (`127.0.0.1:8010`)
  with a password that trace no longer accepted → *"The US admin password … was rejected"* on Presentations. The
  password must equal `traceability-matrix/src/backend/.env` `ADMIN_PASSWORD`. Pointing `.env.local` at production
  (`https://traceability.orcanos.ai`) fails the same way: the production password is only in Vercel
  (`TRACE_ADMIN_PASSWORD`) and Fly (`ADMIN_PASSWORD`) — use https://accounts.orcanos.ai for real links.
- **Customer view of the e-mail** without deploying: render `deck_links._link_email()` locally (a preview HTML), or send
  it through the local trace `mailer` with a link made on the live console.

**1.20.0** (2026-12-16) — **Send a presentation link by e-mail from the console.** User: "allow to send email from the
account management" (before: a `mailto:` link that opened the user's own mail program).

- **Sent by traceability, not here.** This app has no mail of its own; traceability-matrix already has a working SMTP
  `mailer`. New trace route `POST /api/admin/deck-links/{id}/send` (traceability 6.2.6), called through
  `sendDeckLink()` in `lib/trace.ts`, always the US instance like every deck-link call.
- `POST /api/presentations/links {id, action: 'send', to, message}` (`requireAccess('view')`, same as making a link):
  passes `by` = the staff member's email + `by_name` → Reply-To and Cc on the mail. Audited
  `presentation_link_emailed` (group *Secrets & keys*, detail `{id, name, to}`).
- `DeckLinks.tsx`: *E-mail* on every active row and *Send e-mail…* in the "link made" box open a small composer (To +
  optional message; the message replaces "Hello,"). *Make link* on an access request opens it with the requester's
  address. Rows show *e-mailed to … <when>*. Hidden when the trace list says `mail_on: false` (or an older build that
  doesn't send it); then the old `mailto:` button is shown for a request, as before.
- Not verified live: needs traceability 6.2.6 deployed to US with its SMTP secrets. Before that the route returns 404 →
  501 "deploy traceability-matrix first".

**1.19.0** (2026-12-15) — **Limited staff see every screen, not only Accounts.** User: "in Staff I see people can
only see accounts — I want them to track usage, create links to presentations, etc. — so all is available for them."

- **One list decides who opens what:** `SCREEN_ACCESS` in `lib/console-access-key.ts` (client-safe). `AppShell`
  builds the nav from it; every page guard is `requireConsolePage(screen)` (`lib/session.ts`) — no session →
  `/login`, too low → `/accounts`. `AppShell` now wraps the page in `AccessProvider`, so `useCan()` works on
  every screen, and `access` is a required prop.
- **Opened at View:** Usage, Presentations, Website, Security, Notices, Audit log, Disaster recovery, ISO 27001,
  Handbook. Their GET routes moved from `requirePlatformStaff()` to `requireAccess('view')`.
- **Writes:** `POST /api/notices` (notices reach customers, incl. e-mail), `PATCH /api/iso27001/:id`,
  `POST /api/iso27001/runs` → `requireAccess('change')`; the buttons are hidden below Change (`NoticesClient`,
  `Iso27001Client` import, `ResolveControlModal`). `POST /api/presentations/links` → `requireAccess('view')`:
  sharing decks is what any staff member is there for; every link write stays audited with who made it.
- **Still Admin only (`requirePlatformStaff`):** Staff (a limited person there could raise their own level),
  Credits + `settings/credit-limits` (pricing and default limits for every customer), Environment +
  `settings/trace-environment` (switches every trace call for everyone), account delete / move, trace row delete.
- Audit log now readable by limited staff: it carries sign-in failure reasons and client addresses — accepted
  as part of "all is available".

---

**1.18.1** (2026-12-15) — **Presentation links open on a chosen presentation.** User: "the link should
direct to a specific one, even though the index is available — let me select the default presentation when
I create the link."

- **Personal links → *Opens on*** (`components/DeckLinks.tsx`): a select beside *Valid for*, filled from the
  `decks` list trace now returns with `GET /api/admin/deck-links` (served decks + viewers; the main index
  `presentations` is the default and not listed). Last choice kept in `localStorage` (`deckLinks.startDeck`).
  The table and the "link made" banner say where a link opens.
- `POST /api/presentations/links` passes `start_deck` to trace (`createDeckLink`) and audits it in
  `presentation_link_created` (`start_deck`, or `index`).
- **Trace side** (traceability-matrix `deck_links.py`, same day): column `deck_links.start_deck` (added at
  start-up), validated against the served decks; `/d/<code>` redirects there, falling back to the index when
  the deck has been taken off the site. The link still opens every deck; only where it lands changes, so the
  URL stays `/d/<code>` and *Copy link* in the table carries the choice.
- **Older trace build:** no `decks` in the answer → picker hidden, links open the index as before.
- Not changeable after creation (make a new link). Needs a traceability-matrix deploy to show up.

---

**1.18.0** (2026-12-12) — **The console's sign-in settings are its own** *(shares 1.18.0 with the Security page, written in a parallel chat)*. User: "orcanosdemo has nothing to do with account management … move all to master". Until now every sign-in route read QMS's per-tenant `auth_methods` row for `PLATFORM_ACCOUNT` (`orcanosdemo`), so the console's login depended on a customer tenant's row. New master `platform_settings` row `console_auth` (`{google, office365, local}`, secrets AES-GCM via `ENCRYPTION_KEY`), read by `getConsoleAuthConfig()` in new `lib/console-auth.ts`; `api/auth/config`, `google`, `office365`, `local/login` use it. `platformAccount()` / `PLATFORM_ACCOUNT` and `getAuthMethodsConfig` removed. Knock-ons: sessions and audit rows carry `account: "account-management"` (was `orcanosdemo`); the Orcanos sign-in URL fallback is `ORCANOS_LOGIN_URL` directly (it went through `orcanosdemo`'s `orcanos_api_url`, i.e. the demo tenant); `POST /api/accounts/delete` no longer refuses `orcanosdemo` as "the platform account". Seeded live 2026-12-12 from the `orcanosdemo` row (google on, client id + `.com`, secret encrypted; office365 off; local on with its password policy). The `orcanosdemo` `auth_methods` row is untouched (QMS). Verified: `tsc --noEmit`, `next build`, `next start` → `GET /api/auth/config` returns google (fixed id) + local from the new row. Not deployed; Google sign-in not done end to end (redirect URI must be registered on the Google client).

*Added the same day:* **Google = orcanos.com Workspace only.** User: "making sure only orcanos accounts can login … orcanos domain". `api/auth/google` now refuses a profile whose `hd` (hosted domain, set by Google only for Workspace accounts) is not `PLATFORM_EMAIL_DOMAIN` — before, the gate was the email suffix + `email_verified`, which a consumer Google account created on an @orcanos.com address also passes. `completeLogin`'s domain + Staff-list check stays as the second layer. `GET /api/auth/config` sends `hosted_domain` and the login screen adds `hd=` to the authorize URL so Google's chooser offers only orcanos.com accounts (UX only). Orcanos sign-in was already domain-bound by the same `completeLogin` check. **Login screen shows the version** (`v1.18.0` under the card; `appVersion()` passed from `login/page.tsx`, `.login-version`). Verified: `tsc --noEmit`.

---

**1.17.2** (2026-12-12) — **Google sign-in for staff registered through Orcanos.** User: "i want to activate the gmail oauth. make sure that user registered by orcanos still can login (using the email)". Google sign-in already resolves the person by `users.email` and goes through the same `completeLogin` gate, so an Orcanos-registered row needs nothing new — but two things would have refused or downgraded such a person. (1) `findUserByEmail` was an exact `eq.` match; Google returns the address in the identity provider's case → `no_such_user`. Now `ilike` + exact lower-case re-check in code (same pattern as `findUserByEmailOrOrcanosUserName`). (2) `completeLogin` wrote `console_admin:<id>` on every sign-in as `orcanosAdmin ?? role === 'admin'`; a Google sign-in therefore overwrote the Orcanos `Is_admin` answer with `false` for an Orcanos admin added as `role='user'` (1.15.0 staff) → Staff-screen ticks only, or `not_platform_staff`. Now Google / Office 365 keep the answer recorded at the last Orcanos sign-in and write `role === 'admin'` only when nothing was ever recorded. Consequence to know: an Orcanos admin's full access now lasts across Google sign-ins until their next Orcanos sign-in records a different answer — the Staff screen's *Remove* is still the instant kill switch. Activation itself is configuration, not code: `auth_methods.google_client_id` for `orcanosdemo` is still missing its `.com` (checked live 2026-12-12) and `https://accounts.orcanos.ai/auth/callback` must be on that Google client's authorised redirect URIs. Verified: `tsc --noEmit`. Not signed in with Google; not deployed.

---

**1.17.1** (2026-12-11) — **Modules popover: switch beside the wrong name; ALM group.** User: "i activate defects module and its still disable" (screenshot). Cause: in the 1.16.1 grid each `ModuleSwitch` was `[label][switch]`, so a cell's switch sat flush against the *next* cell's label — Risk's switch read as Defects'. Every click went out as `module: "risk"`: master `security_audit_log` shows only `account_module_changed` risk off→on pairs (23:28–23:45Z), the Fly trace log only `risk=0`/`risk=1` saves, never `defects=1`; the Defects save itself works (posted the whole row with `allow_defects=1` to a local trace instance → stored). Fix in `AccountsClient.tsx`: switch first, then label; the label/status block is clickable too (`.acl-mods-pop-text--click`), not when blocked or busy. User: "put these in alm" — new `ALM` group in `MODULE_GROUPS` (`trace`, `risk`, `defects`, = the trace app's *Design Control / ALM* nav section); QMS is now Training, Doc Review, Supplier Portal, Asset Management, BOM, SBOM. Also noted: a failed save on the traceability-owned path of `PUT /api/accounts/modules` writes no audit row (only a toast) — unchanged. Verified: `tsc --noEmit`, `next build`. Not opened in a browser; not deployed.

---

**1.17.0** (2026-12-11) — **Defects licence switch.** User: "add it to account management" (the Defects module, traceability-matrix 6.2.0, `account_access.allow_defects`, opt-in). Done like Asset Management (1.14.0): `ModuleKey` `defects`, catalog entry *Defects* in the QMS group after Risk, `moduleFlag` reads it opt-in (absent = OFF), `supportsDefects()` + `supports_defects` on both account routes, 409 on an instance without the column (`PUT /api/accounts/modules`, `PUT /api/accounts/trace/[tenant]`, `setTraceModules`), tick *Defects* on the Traceability panel after Risk Management, pill hint in `AccountsClient.tsx`. Server side already in traceability-matrix (`admin_api.py` `allow_defects`). Verified: `tsc --noEmit` clean. Not opened in a browser; not deployed.

---

**1.16.1** (2026-12-11) — **Modules popover grouped by type.** User (screenshot of the 320 px popover scrolling through 17 switches): "make it 3 or 4 rows by type". `MODULE_GROUPS` + `groupedModules()` in `src/lib/module-catalog.ts` (Platform: Ask Paul, Multi-language, Home page · QMS: Traceability, Training, Doc Review, Supplier Portal, Asset Management, Risk, BOM, SBOM · Integrations: Jira, GitHub, Azure DevOps · Regulatory (Ask Paul): 510(k), MDSAP, Standards; a module missing from the groups lands in a trailing *Other* so it is never hidden). The popover in `AccountsClient.tsx` is `min(840px, viewport − 16)` wide and renders one titled section per group, switches in a `repeat(auto-fill, minmax(190px, 1fr))` grid (`.acl-mods-pop-group*`, `.acl-mods-pop-grid` in `globals.css`). Placement logic unchanged. Verified: `tsc --noEmit` clean. Not opened in a browser.

---

**1.16.0** (2026-12-09) — **Presentations: personal links.** User: the customer decks were open on the internet — "send links that
are valid for a period of time … one link always open for me". Decided in chat: one link per person that opens every deck,
days chosen per link, Never for the owner, made here, US only. New *Personal links* card at the top of `/presentations`
(`src/components/DeckLinks.tsx`): Create (name, days, Internal), copy box, list with status pill, expiry + time left, last
opened, what was read (visits · decks · slides · minutes, deck names on hover), Copy link / Extend / Cancel (inline confirm),
*Show expired and cancelled*. Route `src/app/api/presentations/links/route.ts` (GET + POST create / expiry / cancel, always
region `us`), helpers in `src/lib/trace.ts`, audit types in `src/lib/audit-events.ts`. Server side = traceability-matrix
6.1.0 `deck_links.py` (`/api/admin/deck-links*`). `tsc` clean; not opened in a browser; needs the traceability deploy first.
**Who opened it** (2026-12-10, folded in; user: "record in the statistics the names that opened the link"): the
Presentations list has a *Who opened it* column (`people`) and a deck's page a *Who opened it* table (`by_viewer`: name,
views, furthest slide, minutes, last view; no link = *(no personal link)*; internal links + bots left out). Server side =
traceability-matrix 6.1.2 `deck_analytics.py`. `tsc` clean; not opened in a browser.

---

**1.15.4** (2026-12-09) — **Sticky sidebar and Accounts grid header/total.** User (screenshot of Accounts): "keep left side fixed. i need to see the low section always. keep grid header sticky". `.app-sidebar` is `position:sticky; top:0; height:100vh; overflow-y:auto` on desktop (the mobile drawer's `position:fixed` still wins below the breakpoint), so the footer (user, Sign out, version) never scrolls away. The Accounts table is wrapped in `.acl-table-scroll` (`max-height:calc(100vh - 220px)`, `overflow:auto`) — `.app-card`'s `overflow:hidden` would defeat a viewport-sticky header — with `thead th` sticky at the top and the `tfoot` Total row sticky at the bottom; their dividers are inset box-shadows because collapsed borders stay behind when a sticky cell moves. Off on mobile (`max-height:none`). The Modules popover is `position:fixed` and already closes on any scroll (capture listener), so the inner scroller does not clip or strand it. Verified: `tsc --noEmit` clean. Not clicked through in a browser.

---

**1.15.3** (2026-12-07) — **Account window scroll, properly.** User, screenshot on deployed 1.15.2 (Ask Paul tab still spilling out of the window): "not working". 1.15.2 made the read-only `<fieldset>` a flex column with `min-height:0`; **Chrome does not pass a flex height limit through a `<fieldset>`** — reproduced headless: the `.acl-detail-body` inside reported `clientHeight === scrollHeight` (1000/1000), i.e. it grew instead of scrolling. Fix: the fieldset is wrapped in a plain `<div class="acl-tab-scroll">` (`flex:1; min-height:0; overflow-y:auto`) that does the scrolling; `.acl-readonly` is back to a plain block. Verified headless in Chrome against the real `globals.css` and class names: modal 706 px in an 802 px viewport (88vh), scroll area 609 px client / 3020 px content, tab strip no overflow. `tsc --noEmit` and `next build` clean. Lesson: never rely on a `<fieldset>` as a flex link in a height chain — put the scroll on a div around it.

---

**1.15.2** (2026-12-07) — **Account window layout fix.** User (screenshot of scopiolabs → Traceability): "fix layout". Cause: 1.15.0 wrapped every tab body except Overview and Spend in the read-only `<fieldset class="acl-readonly">`, which was a plain block between the modal (a `max-height` flex column) and the panel's `.acl-detail-body` (the scroll container). With no flex sizing on the fieldset the body never got a height limit, so it never scrolled and the panel spilled out of the bottom of the modal (Supplier Portal and below rendered over the page). Fix: `.acl-readonly` is now `display:flex; flex-direction:column; flex:1; min-height:0`, and the fieldset is rendered only on the tabs that use it (otherwise its `flex:1` would split the height with Overview/Spend). Also: the tab strip overflowed by a few pixels at 860 px and showed a Windows scrollbar with arrow buttons under the tabs — tab padding 14→12 px and the strip's scrollbar hidden (`scrollbar-width:none` + `::-webkit-scrollbar`; it still scrolls on a narrow window). User, second screenshot (Ask Paul tab): "also cant scroll" — same cause, same fix; that screen also showed the *Active* checkbox drawn inside a grey pill: two unrelated `.acl-switch` rules in `globals.css` (the list's 36×20 pill toggle and the Ask Paul checkbox-with-label) merged. The checkbox variant is now `.acl-active-check` / `.acl-active-check-label` (`.acl-check` is taken by the Traceability checklist). Verified: `tsc --noEmit` and `next build` clean. Not clicked through in a browser.

---

**1.15.1** (2026-12-06) — **Corrects 1.15.0: full access comes from Orcanos, not an Admin box. Console permissions for staff who are not Orcanos admins (View / Change / Create / Ask Paul).** User: "now only admin users can handle accounts. allow me to add a role for a user: if user is admin - he can do all. else - View/Create/Ask Paul/Change …" then, correcting the first cut (which had an Admin box): "admin - this is an orcanos indication - the PS are not admin in orcanos. so you dont show it here. you only show the other permissions. if user is admin - then all this is not relevant. if not - we take permissions from here." **Model:** full access = Orcanos `QW_Login` `Is_admin` at sign-in; otherwise the level ticked on the Staff screen; neither = refused. The four permissions are nested (View ⊂ Change ⊂ Create ⊂ Ask Paul), so they are stored as **one level**. **Storage** (master `platform_settings`, sql/008 — **no migration**; both read queries checked 200 against live master): `console_access:<users.id>` = `{"level": …|null}` — written by the Staff screen, and its existence is also "on the staff list"; `console_admin:<users.id>` = `{"orcanos_admin", "at"}` — written at every sign-in. On the list = `users.role='admin'` (everyone added before 1.15.0) **or** a `console_access` row; new staff get `role='user'` so a PS person never becomes a QMS platform admin, and adding an existing row no longer touches `role`. **Sign-in:** `api/auth/local/login` no longer refuses a non-admin (`orcanos_not_admin` is gone); it passes `Is_admin` to `completeLogin`, which (if listed) records it and computes access; none → `login_denied` `not_platform_staff` with `orcanos_admin`. Google / Office 365 have no Orcanos answer and record `role='admin'` in its place (their pre-1.15.0 gate). A session with no recorded answer yet (signed in before deploy) keeps full access if `role='admin'`. **Gate** (`lib/session.ts`): `consoleAccessOf`, `isConsoleAdmin` (admin-only pages), `isStaffListed`, `getConsoleUser`, `requireAccess(level)` — 404 with no access, 403 too low; `requirePlatformStaff()` now means full access (Orcanos admin on the list). `isPlatformStaff()` is kept only as the QMS predicate. Route levels: View — `GET /api/accounts`, `GET /api/accounts/:id`, usage-logs, backup-status, saved-connection tests, `GET` kind / credit-limits / trace tenant / trace usage, provision job `GET`, environment banner (`GET /api/settings/trace-environment?summary=1`); Change — `PATCH /api/accounts/:id`, `PUT /api/accounts/modules`, `PUT` kind / credit-limits / trace tenant, trace AI config + test, typed-credential tests (`test-connection`, `orcanos/test-login`); Create — `POST /api/accounts`; Ask Paul — `POST /api/accounts` with `provision: true`, `POST /api/accounts/:id/provision-db`, provision job `POST`; full — delete, move, `DELETE /api/accounts/:id`, `DELETE` trace tenant, every non-account screen. **Staff API:** `POST {access}` (null = Orcanos admins only), `PATCH {access}` / `{restore:true}` (old `role:'admin'` = restore), `DELETE` → `role='user'` if it was admin + both rows deleted. **UI:** Staff screen — *Permissions* column and add-form row with four boxes (muted for a row whose last sign-in was as Orcanos admin), status *Orcanos admin · full access* / *Can sign in · level* / *No permissions* (warn) / *Not signed in yet*. `AppShell` shows only *Accounts* below full access, the environment banner as text, "Access: …" under the email. Accounts: *Create Account* hidden below Create; type select and module switches read-only below Change; create form's database tick and the Ask Paul tab's *Create Ask Paul database* disabled without Ask Paul; account window tabs (except Overview and Spend) in a disabled fieldset for View; *Move region* and *Delete* hidden below full access (`AccessContext` / `useCan`). Verified: `tsc --noEmit` and `next build` clean; live master read queries 200. Not clicked through; nothing written to master.

---

**1.15.0** (2026-12-06) — **Console access levels: View / Change / Create / Ask Paul beside Admin.** User: "now only admin users can handle accounts. allow me to add a role for a user: if user is admin - he can do all. else - View/Create/Ask Paul/Change. View - view only. Create - create account (without ask paul db creation) … ask paul - can be checked only if create is checked. change - auto check on create/ask paul. can change modules in trace matrix." The four permissions are nested (View ⊂ Change ⊂ Create ⊂ Ask Paul ⊂ Admin), so they are stored as **one level**, never as flags — an inconsistent combination cannot exist. New `lib/console-access-key.ts` (client-safe: `ConsoleAccess`, `can()`, the checkbox model `flagsOf` / `levelOf` / `toggleFlag`), `lib/console-access.ts` (server: master `platform_settings` key `console_access:<users.id>`, value `{"level": …}` — sql/008, **no migration**; read fails closed). **Admin is still `users.role = 'admin'`**; limited levels leave `role` at `'user'` so they grant nothing in QMS (where `role='admin'` is the platform admin). `lib/session.ts`: `consoleAccessOf(user)` (staff domain required for every level), `getConsoleUser()` for pages, `requireAccess(level)` for routes — **404 with no access at all, 403 with some access but not enough** (the caller can already see the screen). `requirePlatformStaff()` is unchanged and still means Admin. Route levels: View — `GET /api/accounts`, `GET /api/accounts/:id`, usage-logs, backup-status, saved-connection tests, `GET` kind / credit-limits / trace tenant / trace usage, provision job `GET`, the environment banner (`GET /api/settings/trace-environment?summary=1`); Change — `PATCH /api/accounts/:id`, `PUT /api/accounts/modules`, `PUT` kind / credit-limits / trace tenant, trace AI config + its test, typed-credential tests (`test-connection`, `orcanos/test-login`); Create — `POST /api/accounts`; Ask Paul — `POST /api/accounts` with `provision: true` (403 otherwise), `POST /api/accounts/:id/provision-db`, provision job `POST` (tick / retry); Admin — delete, move, `DELETE /api/accounts/:id`, `DELETE` trace tenant, and every non-account screen. Sign-in (`completeLogin`) accepts any level and records it in `login_succeeded.detail.access`; `/api/auth/me` returns `access`. UI: Staff screen has an *Access* column and an *Access* row on the add form with the five boxes (Admin greys the rest; you cannot change your own; confirm on Admin ↔ limited because it changes QMS admin too); *Restore* gives View (was Admin). `AppShell` shows only *Accounts* below Admin, the environment banner as plain text, and "Access: …" under the email. Accounts: *Create Account* hidden below Create, type select and module switches read-only below Change; create form's database tick disabled without Ask Paul; Ask Paul tab's *Create Ask Paul database* disabled without Ask Paul; account window renders every tab except Overview and Spend inside a disabled fieldset for View, and hides *Move region* and *Delete* below Admin. Unchanged and worth knowing: **Orcanos sign-in still requires `Is_admin` in Orcanos for every level** (the gate in `api/auth/local/login`). Verified: `tsc --noEmit` and `next build` clean. Not clicked through; nothing written to master.

---

**1.14.0** (2026-11-26) — **Asset Management licence switch.** traceability-matrix 5.1.0 adds a QMS module, Asset Management, licensed by `account_access.allow_assets` (opt-in, default 0; the admin POST keeps the stored value when the field is absent). Wired exactly like `allow_supplier_portal`: `TraceAccountRow.allow_assets`, `supportsAssets(rows)`, `moduleFlag(…,'assets')`, `ModuleKey` `assets` + catalog entry *Asset Management* (source trace), module pill (`api/accounts/modules` → 409 when the instance predates the column), `supports_assets` on `/api/accounts` and `/api/accounts/trace/[tenant]` (PUT refuses `allow_assets` with 409 there too), and an *Asset Management* tick after *Supplier Portal* on the Traceability panel (hidden with a hint on an older instance). Verified: `tsc --noEmit` clean. Not clicked through; the switch does nothing until traceability-matrix 5.1.0 is deployed.

---

**1.13.1** (2026-11-18) — **Environment screen follow-ups after the first live tests against AWS.** 1.13.0 was deployed (`1ef71af`) with the staging fix; these landed after it. (1) **AWS Staging is EU only** (user: "staging is EU") — defaults `aws_staging.eu = stage.orcanos.com`, US blank; `POST /api/accounts` now refuses a create in **any** region the active environment has no instance for (was EU only; with no environment configured at all a US create still proceeds as before). (2) **Traceability on AWS is served under `/traceability`** — probed: `https://<host>/api/admin/login` answers a 302 to www.orcanos.com (HTML → the screen showed "Unexpected token '<' … not valid JSON"); `https://<host>/traceability/api/admin/login` answers `{"detail":"Incorrect password"}` and `/traceability/api/health` `{"status":"ok","version":"0.1.0"}`. Defaults are now `https://{stage,hub,ushub}.orcanos.com/traceability` for both admin and app URL (stored values are not rewritten — edit them on the screen). (3) **Test connection explains itself** — `testTraceInstance` returns `POST <url>/api/admin/login → HTTP <code> "<server detail>"` plus a cause: 401 = the server HAS an `ADMIN_PASSWORD` (unset answers 503) but a different one — quotes/spaces/newline, not restarted, an env var overriding `.env`, instances differing, lockout after repeats; 503 = down or unset; 403 = address locked out; 302/404/HTML = wrong path. (4) Typed passwords are trimmed before save and test. (5) Environment form inputs fill the row (wrapper divs are flex columns). Live status 2026-11-18 (from this machine): hub `/traceability` up, rejects both the local `.env` `ADMIN_PASSWORD` and the value the user supplied (401); stage `/traceability` 401 with the same values (503 at one point); ushub 503. Local trace on :8010 accepts the local `.env` value (200 + token). Cause is on the AWS side — the running process has a different `ADMIN_PASSWORD` than the `.env` that was edited (app reads a real env var before `.env`; read once per process). Verified: `tsc --noEmit` clean. Not clicked through after these changes.

**1.13.0** (2026-11-18) — **Traceability environment switch (Fly.io → Orcanos AWS).** User: "we are in transition mode from Fly.io for the traceability matrix to Orcanos AWS environment … also we move from sqlite to Postgresql … select a configuration to work with: Fly.IO+SQLITE, AWS Staging+POSTGRE, AWS Production+POSTGRE. I will be able to set the URLs, and other params." Hosts agreed: `hub.orcanos.com` = EU prod, `ushub.orcanos.com` = US prod, `stage.orcanos.com` = staging (**EU only** — US accounts absent and a US create refused while staging is active; the create guard now covers both regions); all accounts move at once (one DB per environment); one active environment for everyone, switched live. **This app never touches the trace database** — only its `/api/admin/*` HTTP API — so SQLite vs Postgres is a label here (backup wording, banner), not a code path. New: `lib/trace-env-key.ts` (client-safe: keys `fly | aws_staging | aws_prod`, defaults, `normaliseUrl`, `parseStoredTraceEnvs`), `lib/trace-env.ts` (server: master `platform_settings` key `trace_environments` — sql/008, **no migration**; 15 s cache; `activeTraceEnv`, `resolveEnv`, `publicEnvs`; on **Fly** a blank URL/password falls back to `TRACE_API_URL(_EU)` / `TRACE_ADMIN_PASSWORD(_EU)` so existing deployments are unchanged; AWS has **no** env fallback), `GET/PUT /api/settings/trace-environment` (+ `?summary=1`; passwords AES-GCM via `lib/crypto.ts`, blank = keep, `clear_password`; switching refused (409) to an environment with no region that has URL + password; audited `platform_setting_changed` key `trace_environments`, passwords as flags only), `POST /api/settings/trace-environment/test` (login + count accounts on any environment; a **stored** password is only sent to its **stored** URL; audited `trace_environment_tested`), `/environment` page + `EnvironmentClient` (three cards with *Switch to this* + confirm; per-environment form with name, database, note, US/EU admin URL, password, app URL, *Test connection*), sidebar banner in `AppShell` (amber when not production), `.env-*` styles. Changed: `lib/trace.ts` resolves URL + password from the active environment on every call (`target()`), token cache keyed `env|region|url` so a switch never reuses a token; `traceRegions()` / `traceConfigured()` are now **async** (every route awaits them); `testTraceInstance()` added. `lib/regions.ts`: `traceApiUrlFor` and `APP_URLS` removed — the Traceability link comes from the active environment (`TraceSourceStatus.app_urls`), Ask Paul's from `ASK_PAUL_URLS`. `TraceSourceStatus` gains `environment` and `app_urls`; the Accounts notice names the environment. EU create / region move check `traceRegions()` of the active environment. Backups hint mentions AWS PostgreSQL backups. No fallback between environments, ever. Not done: traceability-matrix itself (Postgres port) is untouched by request; the AWS admin API paths are assumed at the host root — edit on the screen if they sit under a path. Verified: `tsc --noEmit` and `next build` clean; resolution logic exercised with `tsx` (Fly env fallback, AWS no fallback, URL validation). Not clicked through in a browser; nothing written to master; AWS hosts not called.

**1.12.0** (2026-11-13) — **AI credit limits (daily / weekly / monthly), default + per account, enforced in Ask Paul and Traceability.** User: "add management of credits - add defaults - daily limit, weekly monthly limit. daily is 1000 … weekly is 3000, monthly is 10,000 … once central place. then on each account i can change. when i change in central place - system ask me if to override and show me customers that are different from the default. i can de-select ones not to be override … if customer exceeds credit show message and he cannot use AI" + "it appear in ask paul and in trace matrix. show combined." Mockup: https://claude.ai/artifact/KGRgVNrdX3MiNZAbX8GY2s. Storage: master `platform_settings` (sql/008, live — **no migration**): `credit_limits` (default) and `credit_limits:<tenant>` (own; absence = default). The user said "the Fly DB"; master was chosen because Ask Paul must read the same limits and the shared ledger is there. New: `lib/credit-limits-key.ts` (client-safe: periods, defaults, `validateCreditLimits`, UTC `periodStarts`/`periodResets`, `CreditUsage` shape), `lib/credit-limits.ts` (rows, `creditFactor`, `askPaulUsageFromMaster` — master ledger minus `traceability:*`, `buildUsage`), `GET/PUT /api/settings/credit-limits` (default + `reset_tenants`; 207 naming any reset that failed), `GET/PUT /api/accounts/credit-limits` (own limits or `null` = default; usage = master Ask Paul half + trace half via `getTraceCreditUsage` → trace `GET /api/admin/accounts/{account}/credit-usage`), `CreditLimitsCard` on `/credits` (inputs with ≈$ at the current conversion, own-limits table, override dialog: all differing accounts ticked, select-all, counts), `CreditLimitsPanel` (account window tab *Credit limits*: "Use default limits" switch, own inputs, usage bars), `CreditMeters` (combined bars split Ask Paul purple / Traceability blue, amber outline ≥80 %, red at 100 %), `.cl-*` styles, audit `account_credit_limits_changed` (group *Modules & licences*). Enforcement is in the two apps (their `backend/credit_limits.py`). Verified: `tsc --noEmit` and `next build` clean; the quoted `in.(…)` key filter, the `like.credit_limits:*` list and the ledger date filter answered 200 against live master (read-only — nothing written). UI not clicked through in a browser; nothing written to master yet.

**1.11.1** (2026-11-13) — **Totals footer on the Accounts list.** User: "show total accounts below". `AccountsClient.tsx` adds a `<tfoot>` row (`.acl-total-row` in `globals.css`): *Total: N accounts* over the filtered rows, with "of M" when search or the type filter hides some, plus summed Spend (QMS AI + Traceability, same as each row) and Tokens. Display only. Verified: `tsc --noEmit` clean; not clicked through in a browser.

**1.11.0** (2026-11-13) — **Account type (Customer / Partner / Demo / Sandbox), with a filter on Accounts and Usage.** User: "each account allow to classify as demo/Customer. show in grid, also in usage. for now, make all customers" + "allow filter on usage and account screen" + "add more types: Partner, Sandbox". The four types and their labels live in one list, `ACCOUNT_KINDS` (`lib/account-kind-key.ts`), which drives the grid select, both filters, the chip, `parseKind` and the route's 400; colours `.acl-kind--customer|partner|demo|sandbox` (ok / accent-soft / warn / subtle tokens). Stored in master `platform_settings` (sql/008, already live, so **no migration**) as one row per tenant, key `account_kind:<tenant lower-cased>`, value `{"kind":"customer"|"partner"|"demo"|"sandbox"}` — one row each so two staff editing different accounts can't overwrite each other. **No row = Customer**, which is how "all customers" was done: nothing was written. Keyed on the tenant (`kindKeyOf` in client-safe `lib/account-kind-key.ts`: tenant, else lower-cased name), not the master uuid, because most accounts are trace-only and Usage only knows the tenant. Server: `lib/account-kind.ts` (`listAccountKinds` — a read failure means everyone is Customer, never a broken list; `setAccountKind`), `GET/PUT /api/accounts/kind` (`requirePlatformStaff`, audited `account_kind_changed`, group *Modules & licences*), `GET /api/accounts` adds `kind` to every merged row. Accounts grid: *Type* column with an inline Customer/Demo pill-select (optimistic, rolled back on failure; `.acl-kind` tokens) and a type filter with counts beside the search. Usage: *Type* column and the same filter (shared `localStorage` key `accounts.kindFilter`); when filtered, the tiles are summed from the visible account rows (period-before comparison only for hours and user-days — the only per-account "previous" fields trace returns), the two charts are rebuilt from `account_days`, *Needs attention* follows the filter, and *Most used modules* stays all-accounts and says so (trace has no per-account module split in the summary). Also releases the four Unreleased entries below (Azure DevOps, Supplier Portal + Multi-language, Home page switches; styled selects). Verified: `tsc --noEmit` and `next build` clean; the `platform_settings` read (`key=like.account_kind:*`) and upsert/delete shape round-tripped against live master with a throwaway key (deleted; master again holds only `credits`). UI not yet clicked through in a browser.

**Unreleased → 1.11.0** (2026-11-13) — **Home page licence switch (traceability-matrix 2026-11-13).** User: "the home page shall be handled in the account management; default is not shown as we need to set it up". traceability-matrix added `account_access.allow_home` (default 0, absent reads as OFF; off = no Home, the account lands on Traceability). New `ModuleKey` `home` (catalog label *Home page*, after Multi-language), `moduleFlag` / `supportsHome` / `upsertTraceModules`, the modules route's column map + 409, `supports_home` on the list and the trace tenant route, and a *Home page* tick in the Traceability panel's Access section. Does not count toward "at least one module". Not version-bumped, not deployed. Verified: `tsc --noEmit` clean.

**Unreleased → 1.11.0** (2026-11-12) — **Supplier Portal + Multi-language licence switches (traceability-matrix 2026-11-12).** traceability-matrix added two opt-in columns to `account_access` (default 0, absent reads as OFF): `allow_supplier_portal`, the licence of the new *Supplier Portal* QMS module, and `allow_multi_language`, a feature licence for the UI language picker (off = English only; not a nav module). New `ModuleKey`s `supplier_portal` (catalog label *Supplier Portal*, after Doc Review) and `multi_language` (*Multi-language*, after Ask Paul), `moduleFlag` / `supportsSupplierPortal` / `supportsMultiLanguage` / `upsertTraceModules`, the modules route's column map, `supports_supplier_portal` / `supports_multi_language` on the list, the *Supplier Portal* tick (Modules) and *Multi-language* tick (Access) and the trace PUT; an instance without the column gets a 409, never a silent drop, and the panel omits the field there — same as Azure DevOps. Neither counts toward "at least one module" (`hasReachableModule` unchanged). Not version-bumped, not deployed. Verified: `tsc --noEmit` clean.

**Unreleased → 1.11.0** (2026-11-09) — **Styled toolbar selects.** The region and period selects on *Usage* and *Presentations* were bare browser defaults. New `.acl-select` in `globals.css` copies the traceability SBOM select: no native styling, 34 px tall, 8 px radius, a purple chevron in an `--accent-primary-soft` box behind a hairline divider, and a purple border on hover and focus with a soft focus ring. Tokens only. Not version-bumped. Verified: `tsc --noEmit` clean.

**Unreleased → 1.11.0** (2026-11-09) — **Azure DevOps licence switch.** traceability-matrix (2026-11-09) gave its Integrations module an Azure DevOps connector with its OWN licence, `account_access.allow_azure_devops` (opt-in, default 0); like GitHub, either connector opens the module and each needs its own. New `ModuleKey` `ado` (catalog label *Azure DevOps*, after GitHub), `moduleFlag` / `supportsAzureDevops` / `setTraceModules`, the modules route's column map, `supports_azure_devops` on the list, the *Integrations (Azure DevOps)* tick and the trace PUT; an instance without the column gets a 409, never a silent drop, and the panel omits the field there. Not version-bumped, not deployed. Verified: `tsc --noEmit` clean.

**1.10.2** (2026-11-09) — **Usage page keeps its position on refresh.** `UsageClient` held region, period and
open account in React state only, so a reload started over and `/api/usage` (no `region`) answered with
`regions[0]` = US. They are now saved to `localStorage` key `usage.view` (try/catch, per browser) and restored in
a mount effect *before* the first fetch (a `restored` flag gates the fetch, so the first request is not sent to
the default region and hydration still matches). If the remembered region is no longer configured the route
falls back to its first region; the client now follows `data.region` so the selector never shows one region over
another's data. Verified: `tsc --noEmit` clean.

**1.10.1** (2026-11-08) — **Create Ask Paul database for an existing account.** The Ask Paul tab's
*Create Ask Paul database* only appeared for traceability-only tenants, because `POST /api/accounts`
(`provision: true`) can only insert a new row; an account with a master row but no database (reutsapir,
EU) got only the manual Vector DB form. New `POST /api/accounts/:id/provision-db` (`requirePlatformStaff`)
starts the same resumable job with `payload.attach_account_id` (`startAttachProvisioning`), region read
from the account row. Its last step (`attachToExistingAccount`) PATCHes the db_*/vector_db_* columns and
`is_active = true` instead of inserting, guarded so it never overwrites a database typed in meanwhile
(job fails naming the billed project). Licences untouched. Completion audits `account_database_attached`
(group *Provisioning*) instead of `account_created`. Verified: `tsc --noEmit` clean; not yet run end to end.

**1.10.0** (2026-11-06) — **Presentations page.** traceability-matrix now tracks its served customer decks with its own
no-cookie beacon (`deck_analytics.py`, table `deck_events`, hashed IP, DB-IP Lite country). New nav item
**Presentations** (`/presentations`, `PresentationsClient`), `GET /api/presentations` (`requirePlatformStaff`;
`region`, `days`, `deck`), `getDeckStats()` in `lib/trace.ts` → trace `GET /api/admin/decks/stats` with the admin
token. Summary table per deck; a deck's detail = KPI tiles, views + average seconds per slide, and breakdowns by
country, referrer, device, language, day and UTM campaign / content. A trace 404 → 501 with a "deploy
traceability-matrix first" message. Verified: `tsc --noEmit` clean; not opened in a browser (no trace build with
the route deployed yet).

**1.9.0** (2026-10-23) — **Staff screen.** Three Orcanos staff could not sign in (`no_such_user`
in `security_audit_log`): being an Orcanos admin was never enough — each needs a master `users` row
with `role = 'admin'` and their `orcanos_user_name`, which until now was hand-written SQL. New nav item
**Staff** (`/staff`, `StaffClient`), `GET|POST /api/staff`, `PATCH|DELETE /api/staff/:id`,
`lib/staff.ts`. Staff = `users` rows on `@PLATFORM_EMAIL_DOMAIN`; adding an existing email re-admits that
row; removing sets `role = 'user'` (never deletes — shared with QMS); *Restore* re-admits; a username
change clears `orcanos_account`; a username held by another row → 409; removing yourself → 400. Audit
events `staff_added` / `staff_updated` / `staff_removed` (group *Users & access*). Verified locally against
live master: signed-out 404, validation 400/409, add → change username → remove, self-remove refused, test
row deleted; insert shape checked against the live table. `tsc` and lint clean.

**1.8.0** (2026-10-21) — **Software BOM licence switch.** traceability-matrix 4.30.0 added the Software BOM with its OWN licence, `account_access.allow_sbom` (opt-in, default 0); it opens the BOM module on its own, and the hardware BOM still needs `allow_bom`. New `ModuleKey` `sbom` (catalog label *SBOM*), `moduleFlag` / `supportsSbom` / `setTraceModules`, the modules route's column map, `supports_sbom` on the list, the *Software BOM (SBOM)* tick and the trace PUT; an instance without the column gets a 409, never a silent drop. `hasReachableModule` counts `allow_sbom` (an SBOM-only tenant reaches a module), and so does the panel's *at least one module* check. Verified: `tsc --noEmit` clean.

**1.7.0** (2026-10-16) — **GitHub licence switch.** traceability-matrix 4.28.0 gave its Integrations module a GitHub connector with its OWN licence, `account_access.allow_github` (opt-in, default 0); `allow_integrations` stays Jira, either opens the module, each connector needs its own. New `ModuleKey` `github` (catalog label *GitHub*), `moduleFlag` / `supportsGithub` / `setTraceModules`, the modules route's column map, `supports_github` on the list, the *Integrations (GitHub)* tick and the trace PUT; an instance without the column gets a 409, never a silent drop. Saves spread the stored row, so an older console keeps `allow_github` as stored. Verified: `tsc --noEmit` clean.

**1.6.1** (2026-10-16) — **New accounts start with 510(k) and MDSAP off.** Both create paths
(`POST /api/accounts` without provisioning, and `tickSavingAccount` in `lib/provisioning.ts`) now
write `regulatory_modules: NEW_ACCOUNT_REGULATORY` (`lib/module-catalog.ts`, all three `false`)
into the new row. `REGULATORY_DEFAULTS` and Ask Paul's `REGULATORY_MODULE_DEFAULTS` are deliberately
unchanged: they are what every existing account with no stored key reads as, so flipping them would
have turned 510(k)/MDSAP off for all of those accounts. Needs `sql/007` (already applied since 1.4.0).

---

**1.6.0** (2026-10-15) — **Integrations (Jira) licence.** `account_access.allow_integrations`
(traceability-matrix 4.25.0) is now switchable here, wired exactly like Risk (1.3.0): module key
`integrations` (label **Jira**) in `module-catalog.ts`, `moduleFlag` / `supportsIntegrations` /
`newTraceAccountRow` / `upsertTraceModules` in `lib/trace.ts`, `mergeAccounts`, the module pill route,
`/api/accounts/trace/[tenant]` GET + PUT, and the Traceability tab tick. OPT-IN: an absent column reads
as OFF; turning it on against an instance older than 4.25.0 answers 409 instead of being silently dropped.
It does not count as a reachable module (an account with only Jira still needs Traceability or another
module to sign in to). **Only the licence switch lives here** — every Jira credential (Atlassian app, API
token, the integration's Orcanos user) is entered on the account's own Integrations screen in the trace
app and stored encrypted under that account's `account_id`. The create-account form does not offer it;
switch it on after creation.

---

**1.5.0** (2026-10-15) — **Credits setting, one for all accounts.** New `sql/008_platform_settings.sql`
(master DB, table `platform_settings`, seeded `credits` = `{credits_per_usd: 100, markup: 1.0}`), new
`/credits` page + nav item, `GET/PUT /api/settings/credits` (platform staff only, audited as
`platform_setting_changed`, 409 naming the migration when the table is missing). Ask Paul reads the row
(30 s cache) and shows customers credits = cost USD x markup x credits per $1, computed at read time, so a
change re-prices history. `GET /api/accounts/:id/usage-logs` returns `total_credits` and the Spend tab
shows it beside the $ figure. Defaults are mirrored in Ask Paul's `CREDIT_DEFAULTS` — change both together.

---

**1.4.2** (2026-10-14) — **Modules popover no longer truncates at the bottom of the screen.**

The popover flipped above its trigger only when its *whole* height fitted above. With nine switches
(and two-line blocked reasons) it is taller than either half of a laptop viewport, so for any row near
the middle neither side fitted, it stayed below, and the lower switches ran off-screen with no way to
reach them — the page scroll closed it.

- `ModulesCell` now opens below if it fits, else above if it fits, else on the roomier side with
  `max-height` set to that space; `.acl-mods-pop` scrolls (`overflow-y: auto`,
  `overscroll-behavior: contain`). Height is measured with `scrollHeight`.
- The capture-phase scroll listener that closes the popover ignores scrolls originating inside it —
  otherwise the first wheel tick on the new scrollable list would have closed it.
- Typecheck and build only; not checked in a browser.

---

**1.4.1** (2026-10-13) — **Create an Ask Paul database from a traceability-only tenant.**

A tenant that exists only in traceability has no master `accounts` row, so the Ask Paul tab never
rendered the *Vector DB* section — yet its licence warning told the operator to "fill in the Vector DB
section below". There was no in-dialog way to get Ask Paul onto such a tenant; the Create account form
would work but sends every module tick, rewriting the tenant's existing licences.

- `AskPaulPanel` (trace-only branch) gains **Create Ask Paul database**: `POST /api/accounts` with
  `account_name = tenant`, the row's region, `provision: true` and `modules: {}`. An absent module key
  leaves that licence alone (`upsertTraceModules`), and the route already adopts a same-region
  trace-only tenant. It drives the same resumable job as the create modal (4 s poll; *Retry* resumes
  a failed job rather than billing a second project).
- Blocked with an explanation when the row has no tenant or no region. EU tenants get a warning that
  the EU deployment has no Ask Paul hand-off yet.
- The licence warning now points at the right control for each case.
- `AccountsClient` re-points the open account window at the fresh row after every reload (by tenant
  for a row that gained a master id, else by key). Before, the window kept its stale snapshot, so a
  tenant that just became an account still showed as trace-only until reopened.
- `findResumableJob` skips a failed job whose Supabase project answers **404**. pcure's 2026-08-31
  job still pointed at `klrgfaddrnnawvagomxr`, which had since been deleted, so every new create for
  the name tried to "resume" it and was refused ("already created in the US region … delete the
  project in Supabase first" — it already was). Any answer other than a definite 404 still resumes,
  since wrongly skipping a live job bills a second project.
- **Verified 2026-10-14 in production:** pcure (EU, traceability-only) went through the button — job
  `done`, account `389b1ec7-…` active in `eu`, project `askpaul-pcure` (`eqpjdpshfltlqtxxskgk`) in
  eu-central-1. The first end-to-end provisioning run recorded. The EU deployment still has no Ask
  Paul hand-off, so pcure users do not see the button yet.

---

**1.4.0** (2026-10-13) — **Per-account show/hide for Ask Paul's regulatory modules.**

510(k), MDSAP and the new Standards workspace are sub-modules of Ask Paul with no traceability licence,
so their switch lives only in the master `accounts` row, not in `account_access`.

- `sql/007_regulatory_modules.sql` adds `accounts.regulatory_modules jsonb not null default '{}'`.
  A missing key means the default (`REGULATORY_DEFAULTS` in `lib/module-catalog.ts`): `fda_510k` and
  `mdsap` ON, `standards` OFF, so applying the migration changes nothing by itself. Ask Paul mirrors
  the defaults in `REGULATORY_MODULE_DEFAULTS` (`backend/api.py`); change both together.
- `PUT /api/accounts/modules` handles the three keys before any traceability logic: it needs
  `account_id` (409 without a master row), read-modify-writes the jsonb so one toggle never drops another,
  and writes `account_module_changed`. A missing column answers 409 "run sql/007 first".
- The accounts list reads `regulatory_modules` in a separate, tolerant query, so an unapplied migration
  cannot blank the page.
- `ModuleKey` gained `RegulatoryModuleKey`; `MODULE_COLUMN` excludes it. Enforcement is in Ask Paul
  (403 on the module's routes, cached 30 s) — hiding here is not just cosmetic.
- Not done: agent tools for a hidden module are still offered.

---

**1.3.1** (2026-10-12) — **An account created without an Orcanos URL is listed once.**

Create keys the traceability `account_access` row on `traceTenantForAccount()`, which falls back
to the account name when there is no `orcanos_api_url`. The list's merge (`tenantOf` in
`lib/modules.ts`) had no fallback — no URL meant no tenant — so the master row never claimed the
row its own create had just written. Result: two rows per such account, one master-only showing
no modules and one "trace-only" carrying the licences. Seen on 2026-10-12 (`equashield`: one
`account_created` event, `tenant_from: account_name`; the purge removed one master row and one
trace row).

- `tenantOf` now delegates to `traceTenantForAccount`, so the merge, `askPaulDatabaseExists`
  and `GET /api/accounts/trace/:tenant`'s master lookup all use the rule create and delete
  already used. `askPaulDatabaseExists` selects `account_name` for it.
- Side effect, intended: an account with no Orcanos URL now has a tenant (its name), so its
  module switches are no longer disabled with "set its Orcanos API URL first" — they write the
  row create made.
- Verified with `mergeAccounts` on the `equashield` shape: one row, `trace` + `risk` on.

---

**1.3.0** (2026-10-08) — **Risk Management licence.**

traceability-matrix 4.12.0 added the Risk Management module, licensed by
`account_access.allow_risk` (opt-in, default 0). It is now managed here exactly like Doc Review:

- `ModuleKey` gains `risk`; `MODULES` lists it (so the accounts-list popover shows a *Risk*
  switch and the count reads `n/6`); `mergeAccounts` reports it; Overview shows its state.
- `moduleFlag()` reads an absent `allow_risk` as OFF; `hasReachableModule()` counts it, so a
  Risk-only tenant is a valid licence.
- `supportsRisk()` detects the column. On an older instance every write path
  (`PUT /api/accounts/modules`, `PUT /api/accounts/trace/:tenant`, create via
  `upsertTraceModules`) refuses a Risk change with 409 rather than letting it be silently
  dropped; the list shows why the switch is disabled, and the Traceability tab hides the tick.
- Create form: *Risk Management* checkbox, never pre-ticked.

---

**1.2.0** (2026-10-06) — **Accounts list: modules in a popover.**

Five modules as one clickable pill each wrapped every row onto two lines, and an unlicensed
module took as much room as a licensed one.

- **Modules cell** shows only licensed modules (read-only pills) plus an `n/5 ▾` count. The
  whole cell opens a popover (`ModulesCell` in `AccountsClient.tsx`) with one switch per
  module. Unchanged rules: a module with no source row is a hatched dash, not off; a switch
  that cannot be written is disabled, and its `disabledReason` is now visible text under it,
  not only a tooltip. `scopeNote` (e.g. "this also ADDS the tenant to the allowlist") is shown
  the same way, before the click.
- The popover is `position: fixed`, flips above the trigger when there is no room below, and
  closes on outside click, Escape, scroll or resize.
- A refresh no longer swaps the table for "Loading…" once rows exist, so the popover stays
  open while several modules are toggled one after another.
- **Tenant column removed** — it repeated the account name on every row since the 2026-08-29
  rename. The tenant is shown under the name only when it differs. Search still matches it.
- **"Trace only" badge removed.**
- **Region** shows `US` / `EU` (`REGION_LABELS[*].short`); the full name is in the tooltip.
  Modals keep the long form.
- **Manage…** is a gear icon button (`.btn-icon`) with an `aria-label`.

---

**1.1.1** (2026-10-01) — **New accounts get orca60's schema.**

`sql/bootstrap_new_account.sql` was a hand copy of the QMS file taken at the 2026-08-28
extraction and never updated, so every account created since got none of QMS per-account
migrations `010`–`041` (agents, proposals, SOP rules, 510(k), DHF, RLS, diff analyses,
repository visibility, MDSAP, section metadata). QMS's deploy-time runner would eventually
have applied them, but only on the next QMS deploy, and — with no `schema_migrations`
ledger in the bootstrap — by replaying everything from `003`. `orcanosdemotest`
(created 2026-09-30) is in that state: 16 tables, no ledger.

- **orca60 is the schema master.** New `scripts/snapshot-bootstrap.mjs` reads its live DB
  (Management API) and regenerates the bootstrap: 45 tables, sequences, FKs, indexes,
  6 functions, RLS flags, reference rows, and orca60's 35 ledger rows (latest
  `041_standard_section_metadata.sql`). `agent_definitions` and tenant content excluded.
- **Verified** on a local Postgres 17 + pgvector container set up like Supabase: applies
  cleanly, re-applies cleanly (resume path), and a fingerprint of columns, defaults,
  constraints, indexes, function bodies, RLS, reference-row hashes and ledger matches
  live orca60 line for line (858 lines). Not yet run by a real provisioning job.
- **Drift check.** `saving_account` compares the new DB's `schema_migrations` with
  orca60's and appends any missing filenames, plus the fix, to the job message. Non-fatal.
- `outputFileTracingIncludes` now pins the bootstrap to the provision tick route.

---

**1.1.0** (2026-10-01) — **Delete an account, all of it.**

The only delete was the Ask Paul tab's, which removed the master record and left the traceability
tenant and the Supabase project behind (CLAUDE.md behaviour #8). New: account window → *Overview*
→ *Delete this account…*, typed `DELETE` → `POST /api/accounts/delete`
(`{account_id, tenant, confirm: "DELETE"}` — the word is re-checked server-side).

Order, stopping at the first failure:
1. **Traceability** — `purgeTenant` in the region that holds it (every `account_id`- and
   `account`-keyed table, `account_access` and AI config included), then `deleteRegionDirectory`
   (new, `lib/trace.ts`) on every region, since the purge skips `account_region`.
2. **Supabase** — `deleteSupabaseProject` (new, `lib/provisioning.ts`, Management API
   `DELETE /v1/projects/:ref`) for the ref in `vector_db_host`/`db_host` plus every `project_ref`
   on the name's `account_provisioning` rows. 404 = already gone.
3. **Master** — `account_llm_keys`, `auth_methods`, `account_usage_logs`, `account_provisioning`,
   then `accounts` **last** so a partial run stays visible and can be re-run.

Refused (409): `PLATFORM_ACCOUNT`; a tenant another master account derives; a client tenant that
differs from the server-derived one. Skipped with a warning: the master project and any project
another account points at. Kept: `security_audit_log` (new event `account_purged`, with every
step) and `users` (global). The Ask Paul tab's `DangerZone` is removed;
`DELETE /api/accounts/:id` stays for QMS parity but no button calls it.

⚠️ **Untested against live data** — built, typechecked and `next build` green only. The
Supabase project-delete response and the trace purge from Vercel have not run end to end.

---

**1.0.2** (2026-10-01) — **One tenant, one account.**

Reported: two `orcanosdemotest` rows in the accounts list after the 1.0.1 resume. Master held
**one** row (verified; `accounts_account_name_key` is unique), so the second row came from the
list's join, which matches master to traceability on the **tenant**, not the name
(`mergeAccounts`). Not confirmed which row was the stray — reading production's traceability
instances from a dev machine was not permitted.

`POST /api/accounts` now refuses, with 409 and before anything is written or billed:
- a tenant (`traceTenantForAccount`, compared case-insensitively) that another master account
  already derives — two master rows on one tenant;
- a tenant `findTraceAccount` finds in the **other** region — the master row and the existing
  trace row would never join. The same region is allowed: that is adopting a trace-only tenant.

An unreachable traceability instance skips the second check (logged) rather than blocking every
create.

---

**1.0.1** (2026-10-01) — **Create resumes the failed job for that name.**

1.0.0's *Retry* lives only in the dialog that started the job; close it and the job is
unreachable, and Create asks Supabase for a second `askpaul-<name>` project, which it refuses.
Hit on `orcanosdemotest` straight after the 1.0.0 deploy.

- `POST /api/accounts` (provision path) first calls `findResumableJob(name)` — newest
  `account_provisioning` row for the name (case-insensitive) in `error` with a `project_ref` and no
  `account_id`. If there is one, `resumeWithPayload()` merges the submitted form over the job's
  stored payload (so a blank password keeps the one typed first time) and calls
  `retryProvisioning()`; the response is the same `202 {job}` and the modal polls it as usual.
  Audited as `account_provisioning_retried`.
- **The region cannot change on resume** — the project already lives in one. A mismatch answers
  409 naming the region, rather than recording the account somewhere its database is not.

---

**1.0.0** (2026-09-30) — **First 1.x release.** **Provisioning's schema step works from Vercel; failed jobs resume.**

`running_schema` failed every time with `getaddrinfo ENOTFOUND db.<ref>.supabase.co`: that host
publishes only an AAAA record and Vercel functions are IPv4-only (the trap recorded since
2026-08-31). Hit again on a real run on 2026-09-30, leaving project `aiydgrmdhecxwnzlddmd` created
with no schema and no account.

- `tickRunningSchema` (`src/lib/provisioning.ts`) no longer opens a `pg` connection. It POSTs the
  whole of `sql/bootstrap_new_account.sql` to
  `https://api.supabase.com/v1/projects/<ref>/database/query` with the org token the other steps
  already use — the same route master migrations are applied through. Chosen over the pooler
  (`aws-0-<region>.pooler.supabase.com`, user `postgres.<ref>`) because the pooler's host prefix
  varies per project and would have to be looked up or guessed; the query route has no such
  dependency. The generated DB password is no longer read after project creation. Verified: the
  route answers Node `fetch` (`201`) against the new project — no Cloudflare 1010, which only hits
  urllib's User-Agent.
- **Resume, not restart.** `retryProvisioning()` moves a job in `error` that has a `project_ref`
  and no `account_id` back to `running_schema` (service key already fetched) or `fetching_keys`.
  `POST /api/accounts/provision/:jobId` with `{ "retry": true }` calls it, audits
  `account_provisioning_retried`, then ticks as usual; a non-resumable job answers 409. The create
  modal replaces *Create* with *Retry* for such a job. Pressing Create again was the wrong
  recovery: Supabase refuses the second project with the same name and the first stays billed.
- `sql/bootstrap_new_account.sql` is all `if not exists` / `or replace`, so re-running it on retry
  is safe.
- `pg` stays a dependency — `lib/connections.ts` still uses it for the vector DB test.
