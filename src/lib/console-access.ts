/**
 * Limited console access (1.15.0) — server only. Levels and rules: `console-access-key.ts`.
 *
 * Stored in master `platform_settings` (sql/008, already applied — no migration), ONE ROW PER USER:
 *   key   = `console_access:<users.id>`
 *   value = {"level": "view" | "change" | "create" | "ask_paul"}
 *
 * Why not `users.role`: `role` is shared with QMS, where `'admin'` is the platform admin and
 * anything else is an ordinary user. A View person must not become a QMS admin, so the limited
 * levels live beside the row instead of on it. `admin` stays `role = 'admin'` exactly as before.
 *
 * Fails CLOSED: a read error means no limited access (an admin is unaffected — that is `role`).
 */

import { pgDelete, pgGet, pgUpsert } from './supabase';
import { isLimitedAccess, type LimitedAccess } from './console-access-key';

const PREFIX = 'console_access:';

export async function getLimitedAccess(userId: number): Promise<LimitedAccess | null> {
  try {
    const rows = await pgGet<Array<{ value?: { level?: unknown } }>>(
      `platform_settings?key=eq.${encodeURIComponent(PREFIX + userId)}&select=value`,
    );
    const level = rows[0]?.value?.level;
    return isLimitedAccess(level) ? level : null;
  } catch (e) {
    console.error('[console-access] read failed — treating as no access:', e);
    return null;
  }
}

/** Every stored limited level, by user id. A read failure yields an empty map. */
export async function listLimitedAccess(): Promise<Record<number, LimitedAccess>> {
  try {
    const rows = await pgGet<Array<{ key: string; value?: { level?: unknown } }>>(
      `platform_settings?key=like.${encodeURIComponent(PREFIX)}*&select=key,value`,
    );
    const out: Record<number, LimitedAccess> = {};
    for (const r of rows) {
      const id = Number(r.key.slice(PREFIX.length));
      if (Number.isInteger(id) && isLimitedAccess(r.value?.level)) out[id] = r.value!.level as LimitedAccess;
    }
    return out;
  } catch (e) {
    console.error('[console-access] list failed:', e);
    return {};
  }
}

export async function setLimitedAccess(userId: number, level: LimitedAccess | null, by: string): Promise<void> {
  if (!level) {
    await pgDelete(`platform_settings?key=eq.${encodeURIComponent(PREFIX + userId)}`);
    return;
  }
  await pgUpsert('platform_settings', 'key', {
    key: PREFIX + userId,
    value: { level },
    updated_at: new Date().toISOString(),
    updated_by: by,
  });
}
