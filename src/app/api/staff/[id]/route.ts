/**
 * PATCH  /api/staff/:id — change the Orcanos username / display name, and/or the permissions used
 *                         when Orcanos does not call them an admin (1.15.0): `access`:
 *                         view | change | create | ask_paul | null. Setting `access` also puts a
 *                         removed person back on the list; `restore: true` does that alone
 *                         (the pre-1.15.0 `role: 'admin'` is read as `restore`).
 * DELETE /api/staff/:id — off the list: `role = 'user'` and the console_access rows deleted. The
 *                         `users` row is kept (shared with QMS, keyed by email); see `lib/staff.ts`.
 *
 * Nobody can remove themselves — the last admin doing that locks everyone out, and the only
 * way back is the SQL editor.
 */

import { requirePlatformStaff } from '@/lib/session';
import { getStaff, isStaffEmail, updateStaff, usernameTakenBy } from '@/lib/staff';
import { logSecurityEvent } from '@/lib/audit';
import { clearAccess, getStoredAccess, setLevel } from '@/lib/console-access';
import { isLimitedAccess, type LimitedAccess } from '@/lib/console-access-key';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

const USERNAME_RE = /^[A-Za-z0-9._@-]{1,100}$/;

async function load(ctx: Ctx) {
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return null;
  const row = await getStaff(id);
  // Only rows on the staff domain are this screen's business.
  return row && isStaffEmail(row.email ?? '') ? row : null;
}

export async function PATCH(req: Request, ctx: Ctx) {
  const { user, error } = await requirePlatformStaff();
  if (error) return error;
  try {
    const before = await load(ctx);
    if (!before) return Response.json({ detail: 'Not found' }, { status: 404 });
    const body = (await req.json().catch(() => ({}))) as {
      orcanos_user_name?: string;
      display_name?: string;
      role?: string;
      access?: string | null;
      restore?: boolean;
    };
    const stored = await getStoredAccess(before.id);
    if (!stored) return Response.json({ detail: 'Could not read their current access.' }, { status: 502 });
    const listedBefore = before.role === 'admin' || stored.listed;

    // undefined = permissions unchanged.
    let level: LimitedAccess | null | undefined;
    if (body.access !== undefined) {
      if (body.access !== null && !isLimitedAccess(body.access)) {
        return Response.json({ detail: 'Unknown permission. Use View, Change, Create or Ask Paul.' }, { status: 400 });
      }
      level = body.access as LimitedAccess | null;
    } else if (body.restore || body.role === 'admin') {
      level = stored.level;
    }

    const fields: { orcanos_user_name?: string; display_name?: string } = {};
    if (body.orcanos_user_name !== undefined) {
      const username = body.orcanos_user_name.trim();
      if (!USERNAME_RE.test(username)) {
        return Response.json({ detail: 'Enter their Orcanos username exactly.' }, { status: 400 });
      }
      const taken = await usernameTakenBy(username, before.id);
      if (taken) {
        return Response.json(
          { detail: `The Orcanos username "${username}" is already set on ${taken.email}.` },
          { status: 409 },
        );
      }
      fields.orcanos_user_name = username;
    }
    if (body.display_name !== undefined) fields.display_name = body.display_name.trim().slice(0, 200);
    if (!Object.keys(fields).length && level === undefined) {
      return Response.json({ detail: 'Nothing to change.' }, { status: 400 });
    }

    const row = Object.keys(fields).length ? await updateStaff(before, fields) : before;
    if (level !== undefined) await setLevel(row.id, level, user.email);
    const levelAfter = level === undefined ? stored.level : level;
    await logSecurityEvent('staff_updated', {
      user,
      detail: {
        staff_id: row.id,
        email: row.email,
        changed: [...Object.keys(fields), ...(level !== undefined ? ['access'] : [])],
        before: { listed: listedBefore, access: stored.level, orcanos_user_name: before.orcanos_user_name },
        after: {
          listed: listedBefore || level !== undefined,
          access: levelAfter,
          orcanos_user_name: row.orcanos_user_name,
        },
      },
    });
    return Response.json({ staff: { ...row, listed: listedBefore || level !== undefined, level: levelAfter } });
  } catch (e) {
    return Response.json({ detail: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const { user, error } = await requirePlatformStaff();
  if (error) return error;
  try {
    const before = await load(ctx);
    if (!before) return Response.json({ detail: 'Not found' }, { status: 404 });
    if (before.id === user.id) {
      return Response.json({ detail: 'You cannot remove your own access.' }, { status: 400 });
    }
    const stored = await getStoredAccess(before.id);
    // `role = 'admin'` alone keeps someone on the list (everyone added before 1.15.0), so it goes
    // too — which also ends their platform admin role in QMS, as Remove always did.
    const row = before.role === 'admin' ? await updateStaff(before, { role: 'user' }) : before;
    await clearAccess(row.id);
    await logSecurityEvent('staff_removed', {
      user,
      detail: { staff_id: row.id, email: row.email, previous_role: before.role, previous_access: stored?.level ?? null },
    });
    return Response.json({ staff: { ...row, listed: false, level: null } });
  } catch (e) {
    return Response.json({ detail: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
