/**
 * The shared tail of every successful sign-in: resolve the identity to a master
 * `users` row, enforce the platform-staff gate, issue the session cookie.
 *
 * Kept out of the route files because a Next.js `route.ts` may only export HTTP
 * method handlers and route config — anything else fails the build.
 */

import { platformEmailDomain } from './env';
import { findUserByEmail, touchUser } from './users';
import { consoleAccessOf, createSessionToken, isStaffListed, setSessionCookie } from './session';
import { getStoredAccess, setOrcanosAdmin } from './console-access';
import { logSecurityEvent } from './audit';

export async function completeLogin(
  email: string,
  displayName: string,
  method: string,
  account: string,
  /**
   * Extra fields merged into the `login_succeeded` audit detail. Orcanos
   * sign-in passes the server it authenticated against, which since 0.2.7 can
   * come from the request — after an incident, "which host said yes" is the
   * first thing you need and it is recoverable nowhere else.
   */
  extraDetail: Record<string, unknown> = {},
  /**
   * 1.15.0 — what Orcanos `QW_Login` said (`Is_admin`). An Orcanos admin gets full access; anyone
   * else gets the permissions ticked on the Staff screen. Google / Office 365 sign-in has no
   * Orcanos answer and passes nothing: `users.role = 'admin'` stands in for it, which is exactly
   * what those methods required before 1.15.0.
   */
  orcanosAdmin?: boolean,
): Promise<Response> {
  const existing = await findUserByEmail(email);

  // No auto-provisioning. QMS creates a users row for any identity that
  // completes OAuth; a console that administers every tenant must not. Staff
  // are added deliberately by an existing admin.
  if (!existing) {
    await logSecurityEvent('login_failed', {
      accountName: account,
      detail: { method, email, reason: 'no_such_user' },
      success: false,
    });
    return Response.json(
      { detail: 'This account is not registered for the platform console.' },
      { status: 403 },
    );
  }

  // On the staff list, then: Orcanos admin → everything; else the Staff screen's ticks (1.15.0).
  let access: Awaited<ReturnType<typeof consoleAccessOf>> = null;
  if (await isStaffListed(existing)) {
    if (orcanosAdmin !== undefined) {
      // Orcanos sign-in: record what QW_Login said.
      await setOrcanosAdmin(existing.id, orcanosAdmin);
    } else {
      // Google / Office 365 (1.17.2): no Orcanos answer. Keep the one recorded at the person's
      // last Orcanos sign-in — overwriting it with `role === 'admin'` cut an Orcanos admin
      // added as role='user' (1.15.0 staff) down to their ticks, or out entirely. Only when
      // nothing was ever recorded does `role` stand in, as it did before 1.15.0.
      const stored = await getStoredAccess(existing.id);
      if (stored && !stored.orcanosAdminAt) await setOrcanosAdmin(existing.id, existing.role === 'admin');
    }
    access = await consoleAccessOf(existing);
  }
  if (!access) {
    await logSecurityEvent('login_denied', {
      user: existing,
      accountName: account,
      detail: { method, reason: 'not_platform_staff', orcanos_admin: orcanosAdmin ?? null },
      success: false,
    });
    return Response.json(
      {
        detail:
          `Platform console access requires an @${platformEmailDomain()} account that is an Orcanos ` +
          'administrator, or has permissions on the Staff screen.',
      },
      { status: 403 },
    );
  }

  const user = await touchUser(existing, displayName);
  const token = await createSessionToken(
    user.id,
    user.email,
    user.display_name ?? '',
    account,
    method,
  );
  await setSessionCookie(token);
  await logSecurityEvent('login_succeeded', {
    user,
    accountName: account,
    detail: { method, app: 'account-management', access, ...extraDetail },
  });

  return Response.json({
    user: {
      id: user.id,
      email: user.email,
      display_name: user.display_name,
      auth_method: method,
    },
  });
}
