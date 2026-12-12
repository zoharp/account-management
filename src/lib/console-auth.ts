/**
 * The console's own sign-in settings (1.18.0) — server only.
 *
 * Master `platform_settings` key `console_auth`:
 *   {
 *     "google":    { "enabled": bool, "client_id": str, "secret_encrypted": str },
 *     "office365": { "enabled": bool, "client_id": str, "secret_encrypted": str, "tenant": str },
 *     "local":     { "enabled": bool, "password_policy": {…} | null }
 *   }
 *
 * Before 1.18.0 the login screen borrowed a customer account's `auth_methods` row, named by the
 * `PLATFORM_ACCOUNT` env var (`orcanosdemo`). That tied the console's sign-in to a tenant that has
 * nothing to do with it — edit or delete that account and the console lost its login. The console
 * is the platform, not a tenant, so its settings are a platform setting.
 *
 * Secrets are AES-256-GCM (`lib/crypto.ts`) and never leave the server; `GET /api/auth/config`
 * sends only the public client ids.
 */

import { decryptSecret } from './crypto';
import { pgGet } from './supabase';

export const CONSOLE_AUTH_KEY = 'console_auth';

/** The label this console's sign-ins carry in the session's `account` claim and the audit log. */
export const CONSOLE_ACCOUNT = 'account-management';

export interface ConsoleAuthConfig {
  google_enabled: boolean;
  google_client_id: string | null;
  google_secret: string | null;
  office365_enabled: boolean;
  office365_client_id: string | null;
  office365_secret: string | null;
  office365_tenant: string | null;
  local_enabled: boolean;
  password_policy: Record<string, unknown> | null;
}

type Stored = {
  google?: { enabled?: boolean; client_id?: string; secret_encrypted?: string };
  office365?: { enabled?: boolean; client_id?: string; secret_encrypted?: string; tenant?: string };
  local?: { enabled?: boolean; password_policy?: Record<string, unknown> | null };
};

const dec = (v?: string) => (v ? decryptSecret(v) : null);

/** The settings, or null when the row does not exist. Throws on a read or decrypt failure. */
export async function getConsoleAuthConfig(): Promise<ConsoleAuthConfig | null> {
  const rows = await pgGet<Array<{ value: Stored | null }>>(
    `platform_settings?key=eq.${CONSOLE_AUTH_KEY}&select=value`,
  );
  const v = rows[0]?.value;
  if (!v) return null;
  return {
    google_enabled: v.google?.enabled === true,
    google_client_id: v.google?.client_id || null,
    google_secret: dec(v.google?.secret_encrypted),
    office365_enabled: v.office365?.enabled === true,
    office365_client_id: v.office365?.client_id || null,
    office365_secret: dec(v.office365?.secret_encrypted),
    office365_tenant: v.office365?.tenant || null,
    local_enabled: v.local?.enabled === true,
    password_policy: v.local?.password_policy ?? null,
  };
}
