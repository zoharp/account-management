/**
 * Console access (1.15.0) — server only. Levels and rules: `console-access-key.ts`.
 *
 * **Full access comes from Orcanos, not from here.** At an Orcanos sign-in `QW_Login` reports
 * `Is_admin`; an Orcanos admin gets everything. Anyone else — Professional Services, who are not
 * Orcanos admins — gets the permissions ticked on the Staff screen (View / Change / Create /
 * Ask Paul), and with none ticked cannot sign in.
 *
 * Stored in master `platform_settings` (sql/008, already applied — no migration), two rows per user:
 *   `console_access:<users.id>` = {"level": "view"|"change"|"create"|"ask_paul"|null}
 *       Written by the Staff screen. Its EXISTENCE also means "on the staff list" (besides
 *       `users.role = 'admin'`, which is how everyone added before 1.15.0 is on it).
 *   `console_admin:<users.id>`  = {"orcanos_admin": bool, "at": iso}
 *       Written at every sign-in: what Orcanos said. Read on every request, so it lasts until the
 *       next sign-in — the same 24 h exposure `Is_admin` always had (it was read once at login).
 *
 * Why not `users.role`: it is shared with QMS, where `'admin'` makes a platform admin. A PS person
 * must not become one, so new staff are added with `role = 'user'` and a `console_access` row.
 *
 * Fails CLOSED: a read error means no access.
 */

import { pgDelete, pgGet, pgUpsert } from './supabase';
import { isLimitedAccess, type LimitedAccess } from './console-access-key';

const LEVEL = 'console_access:';
const ADMIN = 'console_admin:';

export interface StoredAccess {
  /** A `console_access` row exists — the person was added on the Staff screen (1.15.0+). */
  listed: boolean;
  level: LimitedAccess | null;
  /** What Orcanos `Is_admin` said at the last sign-in. */
  orcanosAdmin: boolean;
  orcanosAdminAt: string | null;
}

type Row = { key: string; value?: { level?: unknown; orcanos_admin?: unknown; at?: unknown } | null };

function fold(rows: Row[], id: number): StoredAccess {
  const lv = rows.find((r) => r.key === LEVEL + id);
  const ad = rows.find((r) => r.key === ADMIN + id);
  return {
    listed: Boolean(lv),
    level: isLimitedAccess(lv?.value?.level) ? (lv!.value!.level as LimitedAccess) : null,
    orcanosAdmin: ad?.value?.orcanos_admin === true,
    orcanosAdminAt: typeof ad?.value?.at === 'string' ? ad.value.at : null,
  };
}

export async function getStoredAccess(userId: number): Promise<StoredAccess | null> {
  try {
    const keys = [LEVEL + userId, ADMIN + userId].map((k) => `"${k}"`).join(',');
    const rows = await pgGet<Row[]>(`platform_settings?key=in.(${encodeURIComponent(keys)})&select=key,value`);
    return fold(rows, userId);
  } catch (e) {
    console.error('[console-access] read failed — treating as no access:', e);
    return null;
  }
}

/** Every user's stored access, by id. A read failure yields an empty map. */
export async function listStoredAccess(): Promise<Record<number, StoredAccess>> {
  try {
    const rows = await pgGet<Row[]>(
      `platform_settings?or=(key.like.${encodeURIComponent(LEVEL)}*,key.like.${encodeURIComponent(ADMIN)}*)&select=key,value`,
    );
    const ids = new Set<number>();
    for (const r of rows) {
      const id = Number(r.key.slice(r.key.indexOf(':') + 1));
      if (Number.isInteger(id)) ids.add(id);
    }
    const out: Record<number, StoredAccess> = {};
    for (const id of ids) out[id] = fold(rows, id);
    return out;
  } catch (e) {
    console.error('[console-access] list failed:', e);
    return {};
  }
}

/** Put the person on the staff list with these permissions (`null` = Orcanos admins only). */
export async function setLevel(userId: number, level: LimitedAccess | null, by: string): Promise<void> {
  await pgUpsert('platform_settings', 'key', {
    key: LEVEL + userId,
    value: { level },
    updated_at: new Date().toISOString(),
    updated_by: by,
  });
}

/** Record what Orcanos said at this sign-in. */
export async function setOrcanosAdmin(userId: number, orcanosAdmin: boolean): Promise<void> {
  const at = new Date().toISOString();
  await pgUpsert('platform_settings', 'key', {
    key: ADMIN + userId,
    value: { orcanos_admin: orcanosAdmin, at },
    updated_at: at,
    updated_by: 'sign-in',
  });
}

/** Off the staff list: both rows go. */
export async function clearAccess(userId: number): Promise<void> {
  await pgDelete(`platform_settings?key=in.(${encodeURIComponent(`"${LEVEL + userId}","${ADMIN + userId}"`)})`);
}
