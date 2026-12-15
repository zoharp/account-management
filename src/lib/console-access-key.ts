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
 * `admin` is NOT set on the Staff screen: it is what Orcanos says at sign-in (`QW_Login`
 * `Is_admin`). An Orcanos admin gets everything and the boxes do not matter; anyone else — e.g.
 * Professional Services — gets the level ticked on the Staff screen (`lib/console-access.ts`).
 */

export type ConsoleAccess = 'view' | 'change' | 'create' | 'ask_paul' | 'admin';

export const ACCESS_ORDER: readonly ConsoleAccess[] = ['view', 'change', 'create', 'ask_paul', 'admin'];

/** The levels the Staff screen sets (`admin` comes from Orcanos at sign-in). */
export type LimitedAccess = Exclude<ConsoleAccess, 'admin'>;

export const ACCESS_LABELS: Record<ConsoleAccess, string> = {
  view: 'View',
  change: 'Change',
  create: 'Create',
  ask_paul: 'Create + Ask Paul',
  admin: 'Full (Orcanos admin)',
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

// ── Which screen needs which level (1.19.0) ──────────────────────────────────

/**
 * One list for the nav (`AppShell`) and the page guards (`requireConsolePage`). Every working
 * screen opens at View — what someone may *change* on it is decided by its routes (`change` for
 * writes). Only the three screens that govern the console itself stay Admin: Staff (who gets
 * access — a limited person there could promote themselves), Credits (pricing and default limits
 * for every customer) and Environment (switches every trace call for everyone).
 */
export const SCREEN_ACCESS = {
  accounts: 'view',
  staff: 'admin',
  credits: 'admin',
  environment: 'admin',
  presentations: 'view',
  website: 'view',
  usage: 'view',
  security: 'view',
  notices: 'view',
  audit: 'view',
  'disaster-recovery': 'view',
  iso27001: 'view',
  handbook: 'view',
} as const satisfies Record<string, ConsoleAccess>;

export type ConsoleScreen = keyof typeof SCREEN_ACCESS;

// ── The checkbox model the Staff screen shows ────────────────────────────────

/** The Staff screen's four boxes. There is no Admin box — that comes from Orcanos. */
export type AccessFlag = 'view' | 'change' | 'create' | 'ask_paul';
export type AccessFlags = Record<AccessFlag, boolean>;

export function flagsOf(level: ConsoleAccess | null): AccessFlags {
  return {
    view: can(level, 'view'),
    change: can(level, 'change'),
    create: can(level, 'create'),
    ask_paul: can(level, 'ask_paul'),
  };
}

/** The highest level the ticks describe; `null` = no access. */
export function levelOf(f: AccessFlags): LimitedAccess | null {
  if (f.ask_paul) return 'ask_paul';
  if (f.create) return 'create';
  if (f.change) return 'change';
  if (f.view) return 'view';
  return null;
}

/**
 * Tick or untick one box and keep the rest consistent:
 * ticking Ask Paul ticks Create, Change and View; ticking Create ticks Change and View; ticking
 * Change ticks View. Unticking a box unticks everything that depends on it.
 */
export function toggleFlag(level: LimitedAccess | null, flag: AccessFlag, on: boolean): LimitedAccess | null {
  if (on) return can(level, flag) ? level : flag;
  // Off: drop to the level just below the one unticked.
  const below = ACCESS_ORDER.indexOf(flag) - 1;
  return below >= 0 ? (ACCESS_ORDER[below] as LimitedAccess) : null;
}
