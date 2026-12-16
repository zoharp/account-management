# The platform gate, Orcanos sign-in, Staff screen, console permissions

> Moved verbatim out of `CLAUDE.md` on 2026-12-16 to save tokens (CLAUDE.md loads into every chat; this file loads only when read). Still the source of truth for its topic.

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

