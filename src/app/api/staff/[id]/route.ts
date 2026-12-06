/**
 * PATCH  /api/staff/:id — change the Orcanos username / display name, or the console access
 *                         (`access`: admin | ask_paul | create | change | view | null — 1.15.0;
 *                         the older `role: 'admin'` still means "access: admin").
 * DELETE /api/staff/:id — remove console access: `role = 'user'` and no limited level. The row is
 *                         kept (shared with QMS, keyed by email); see `lib/staff.ts`.
 *
 * Nobody can remove themselves — the last admin doing that locks everyone out, and the only
 * way back is the SQL editor.
 */

import { requirePlatformStaff } from '@/lib/session';
import { getStaff, isStaffEmail, updateStaff, usernameTakenBy } from '@/lib/staff';
import { logSecurityEvent } from '@/lib/audit';
import { getLimitedAccess, setLimitedAccess } from '@/lib/console-access';
import { isConsoleAccess, type ConsoleAccess } from '@/lib/console-access-key';

async function accessOf(row: { id: number; role: string }): Promise<ConsoleAccess | null> {
  return row.role === 'admin' ? 'admin' : getLimitedAccess(row.id);
}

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
    };
    const fields: { orcanos_user_name?: string; display_name?: string; role?: 'admin' | 'user' } = {};
    // `access` — undefined = unchanged, null = remove. `role: 'admin'` is the pre-1.15.0 Restore.
    let access: ConsoleAccess | null | undefined =
      body.access !== undefined ? (body.access as ConsoleAccess | null) : body.role === 'admin' ? 'admin' : undefined;
    if (access !== undefined && access !== null && !isConsoleAccess(access)) {
      return Response.json({ detail: 'Unknown access level.' }, { status: 400 });
    }
    const accessBefore = await accessOf(before);
    if (access !== undefined && access === accessBefore) access = undefined;
    if (access !== undefined && before.id === user.id) {
      return Response.json({ detail: 'You cannot change your own access.' }, { status: 400 });
    }
    if (access !== undefined) fields.role = access === 'admin' ? 'admin' : 'user';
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
    if (!Object.keys(fields).length) return Response.json({ detail: 'Nothing to change.' }, { status: 400 });

    const row = await updateStaff(before, fields);
    if (access !== undefined) await setLimitedAccess(row.id, access === 'admin' ? null : access, user.email);
    const accessAfter = access === undefined ? accessBefore : access;
    await logSecurityEvent('staff_updated', {
      user,
      detail: {
        staff_id: row.id,
        email: row.email,
        changed: Object.keys(fields),
        before: { role: before.role, access: accessBefore, orcanos_user_name: before.orcanos_user_name },
        after: { role: row.role, access: accessAfter, orcanos_user_name: row.orcanos_user_name },
      },
    });
    return Response.json({ staff: { ...row, access: accessAfter } });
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
    const accessBefore = await accessOf(before);
    const row = await updateStaff(before, { role: 'user' });
    await setLimitedAccess(row.id, null, user.email);
    await logSecurityEvent('staff_removed', {
      user,
      detail: { staff_id: row.id, email: row.email, previous_role: before.role, previous_access: accessBefore },
    });
    return Response.json({ staff: row });
  } catch (e) {
    return Response.json({ detail: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
