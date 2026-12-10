/**
 * System notices (planned downtime) shown in the traceability app + e-mailed to its users.
 * Proxies traceability-matrix `/api/admin/notices*` (notices.py, 6.1.2). Platform staff only.
 *
 * GET                       → every notice of every connected region, tagged with its region.
 * POST {action:'create', regions:[…], notice}   → one notice per region picked.
 * POST {action:'update'|'cancel'|'delete'|'email', region, id, …}
 *   email: {dry_run:true} = recipient count; {dry_run:false, resend?} = send (once unless resend).
 */

import { requirePlatformStaff } from '@/lib/session';
import { logSecurityEvent } from '@/lib/audit';
import {
  cancelTraceNotice, createTraceNotice, listTraceAccounts, deleteTraceNotice, emailTraceNotice, listTraceNotices,
  traceRegions, updateTraceNotice, TraceApiError, type TraceNotice, type TraceNoticeInput,
} from '@/lib/trace';
import type { DataRegion } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function fail(e: unknown) {
  const status = e instanceof TraceApiError ? e.status : 502;
  return Response.json({ detail: e instanceof Error ? e.message : String(e) }, { status: status === 404 ? 501 : status });
}

export async function GET() {
  const { error } = await requirePlatformStaff();
  if (error) return error;
  const regions = await traceRegions();
  if (!regions.length) {
    return Response.json({ detail: 'Traceability is not connected in the active environment (see the Environment screen).' }, { status: 503 });
  }
  const notices: TraceNotice[] = [];
  const mail: Record<string, unknown> = {};
  const errors: Record<string, string> = {};
  await Promise.all(regions.map(async (r) => {
    try {
      const d = await listTraceNotices(r);
      d.notices.forEach((n) => notices.push({ ...n, region: r }));
      mail[r] = d.mail;
    } catch (e) {
      errors[r] = e instanceof TraceApiError && e.status === 404
        ? 'This region runs an older build without notices (needs 6.1.2).'
        : (e instanceof Error ? e.message : String(e));
    }
  }));
  notices.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  // Tenants per region, for the "Only these accounts" picker. Unreadable = free typing only.
  const accounts: Record<string, string[]> = {};
  try {
    for (const row of await listTraceAccounts()) {
      if (!row.region) continue;
      (accounts[row.region] ??= []).push(row.account.toLowerCase());
    }
    Object.values(accounts).forEach((l) => l.sort());
  } catch { /* the picker falls back to typed names */ }
  return Response.json({ regions, notices, mail, errors, accounts });
}

export async function POST(req: Request) {
  const { user, error } = await requirePlatformStaff();
  if (error) return error;
  const body = await req.json().catch(() => ({}));
  const regions = await traceRegions();
  const by = user!.email;
  const action = String(body.action || '');

  if (action === 'create') {
    const want: DataRegion[] = (Array.isArray(body.regions) ? body.regions : []).filter((r: DataRegion) => regions.includes(r));
    if (!want.length) return Response.json({ detail: 'Pick at least one region.' }, { status: 422 });
    const input = { ...(body.notice as TraceNoticeInput), by };
    const done: TraceNotice[] = [];
    const errors: Record<string, string> = {};
    for (const r of want) {
      try { done.push({ ...(await createTraceNotice(r, input)), region: r }); }
      catch (e) { errors[r] = e instanceof Error ? e.message : String(e); }
    }
    await logSecurityEvent('notice_created', { user, detail: { title: input.title, kind: input.kind, regions: want, accounts: input.accounts, errors } });
    return Response.json({ notices: done, errors }, { status: done.length ? 200 : 502 });
  }

  const region = body.region as DataRegion;
  const id = String(body.id || '');
  if (!regions.includes(region) || !id) return Response.json({ detail: 'region and id are required.' }, { status: 422 });
  try {
    if (action === 'update') {
      const n = await updateTraceNotice(region, id, { ...(body.notice as TraceNoticeInput), by });
      await logSecurityEvent('notice_updated', { user, detail: { id, region, title: n.title } });
      return Response.json({ notice: { ...n, region } });
    }
    if (action === 'cancel') {
      const n = await cancelTraceNotice(region, id);
      await logSecurityEvent('notice_cancelled', { user, detail: { id, region, title: n.title } });
      return Response.json({ notice: { ...n, region } });
    }
    if (action === 'delete') {
      await deleteTraceNotice(region, id);
      await logSecurityEvent('notice_deleted', { user, detail: { id, region } });
      return Response.json({ ok: true });
    }
    if (action === 'email') {
      const dry = body.dry_run !== false;
      const out = await emailTraceNotice(region, id, { dry_run: dry, resend: Boolean(body.resend), by });
      if (!dry) await logSecurityEvent('notice_emailed', { user, detail: { id, region, recipients: out.recipients, resend: Boolean(body.resend) } });
      return Response.json(out);
    }
  } catch (e) {
    return fail(e);
  }
  return Response.json({ detail: 'Unknown action.' }, { status: 422 });
}
