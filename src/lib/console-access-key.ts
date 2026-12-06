/**
 * Console access levels (1.15.0) — client-safe: no imports, used by the Staff screen and the
 * Accounts UI as well as the server gate (`lib/session.ts`).
 *
 * The four permissions the Staff screen shows as checkboxes are NESTED, so they are stored as one
 * level, never as independent flags — a combination like "Ask Paul without Create" cannot exist:
 *
 *   view      — read every account screen; change nothing
 *   change    — + edit existing accounts: module licences (traceability), settings, credentials,
 *               type, credit limits, AI config
 *   create    — + create accounts (no database — no Supabase project)
 *   ask_paul  — + create an Ask Paul database (provisioning: a real, billable Supabase project)
 *   admin     — everything, including delete, region move, Staff and every other screen
 *
 * `admin` is `users.role = 'admin'` (shared with QMS — it is QMS's platform admin too). The four
 * lower levels are `platform_settings` rows (`lib/console-access.ts`) and leave `role` alone, so
 * giving someone View here grants nothing in QMS.
 */

export type ConsoleAccess = 'view' | 'change' | 'create' | 'ask_paul' | 'admin';

export const ACCESS_ORDER: readonly ConsoleAccess[] = ['view', 'change', 'create', 'ask_paul', 'admin'];

/** The levels stored in `platform_settings` (admin lives on `users.role`). */
export type LimitedAccess = Exclude<ConsoleAccess, 'admin'>;

export const ACCESS_LABELS: Record<ConsoleAccess, string> = {
  view: 'View',
  change: 'Change',
  create: 'Create',
  ask_paul: 'Create + Ask Paul',
  admin: 'Admin',
};

export function isConsoleAccess(v: unknown): v is ConsoleAccess {
  return typeof v === 'string' && (ACCESS_ORDER as readonly string[]).includes(v);
}

export function isLimitedAccess(v: unknown): v is LimitedAccess {
  return isConsoleAccess(v) && v !== 'admin';
}

/** Does `have` include `need`? `null` (no access) includes nothing. */
export function can(have: ConsoleAccess | null | undefined, need: ConsoleAccess): boolean {
  if (!have) return false;
  return ACCESS_ORDER.indexOf(have) >= ACCESS_ORDER.indexOf(need);
}

// ── The checkbox model the Staff screen shows ────────────────────────────────

export type AccessFlag = 'admin' | 'view' | 'create' | 'ask_paul' | 'change';
export type AccessFlags = Record<AccessFlag, boolean>;

export function flagsOf(level: ConsoleAccess | null): AccessFlags {
  return {
    admin: level === 'admin',
    view: can(level, 'view'),
    change: can(level, 'change'),
    create: can(level, 'create'),
    ask_paul: can(level, 'ask_paul'),
  };
}

/** The highest level the ticks describe; `null` = no access. */
export function levelOf(f: AccessFlags): ConsoleAccess | null {
  if (f.admin) return 'admin';
  if (f.ask_paul) return 'ask_paul';
  if (f.create) return 'create';
  if (f.change) return 'change';
  if (f.view) return 'view';
  return null;
}

/**
 * Tick or untick one box and keep the rest consistent:
 * ticking Ask Paul ticks Create, Change and View; ticking Create ticks Change and View; ticking
 * Change ticks View. Unticking a box unticks everything that depends on it. Admin is all-or-nothing.
 */
export function toggleFlag(level: ConsoleAccess | null, flag: AccessFlag, on: boolean): ConsoleAccess | null {
  if (flag === 'admin') return on ? 'admin' : 'ask_paul';
  if (on) {
    const next = flag as ConsoleAccess;
    return can(level, next) ? level : next;
  }
  // Off: drop to the level just below the one unticked.
  const below = ACCESS_ORDER.indexOf(flag as ConsoleAccess) - 1;
  return below >= 0 ? ACCESS_ORDER[below] : null;
}
