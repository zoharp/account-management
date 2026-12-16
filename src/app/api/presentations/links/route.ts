/**
 * Personal links to the customer presentations (traceability-matrix deck_links.py, 2026-12-09).
 *
 * GET  /api/presentations/links                       — every link + what each person read
 * POST /api/presentations/links {name, days, internal} — new link (days 0 = never)
 * POST /api/presentations/links {id, action: 'expiry', days} — new expiry = today + days
 * POST /api/presentations/links {id, action: 'cancel'}       — stops the link at once
 * POST /api/presentations/links {id, action: 'dismiss'}      — closes a "Request access" request
 * POST {name, days, internal, request_id}                      — a link made for a request answers it
 * POST {…, start_deck: '<slug>'}                                 — the link opens that presentation, not the index
 * POST {id, action: 'send', to, greeting_name, message}           — e-mails the link (traceability's mail; Reply-To + Cc = me; signed Orcanos Team)
 *
 * Platform staff only. Always the US instance: decks are served and checked at
 * traceability.orcanos.ai (user decision — presentations are not per region).
 */

import { logSecurityEvent } from '@/lib/audit';
import { requireAccess } from '@/lib/session';
import {
  cancelDeckLink, createDeckLink, dismissDeckRequest, listDeckLinks, sendDeckLink, setDeckLinkExpiry, traceRegions, TraceApiError,
} from '@/lib/trace';
import type { DataRegion } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const REGION: DataRegion = 'us';

async function usRegion(): Promise<Response | null> {
  const regions = await traceRegions();
  if (!regions.includes(REGION)) {
    return Response.json(
      { detail: 'Traceability US is not connected in the active environment (see the Environment screen).' },
      { status: 503 });
  }
  return null;
}

function fail(e: unknown) {
  const status = e instanceof TraceApiError ? e.status : 502;
  return Response.json(
    { detail: status === 404 ? 'Traceability runs a version without presentation links yet — deploy traceability-matrix first.'
      : e instanceof Error ? e.message : String(e) },
    { status: status === 404 ? 501 : status });
}

function days(v: unknown): number {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? Math.min(n, 3650) : 0;
}

export async function GET() {
  const { error } = await requireAccess('view');
  if (error) return error;
  const bad = await usRegion();
  if (bad) return bad;
  try {
    return Response.json(await listDeckLinks(REGION));
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: Request) {
  const { user, error } = await requireAccess('view'); // any staff may share decks (1.19.0)
  if (error) return error;
  const bad = await usRegion();
  if (bad) return bad;
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    if (b.action === 'cancel') {
      const r = await cancelDeckLink(REGION, Number(b.id));
      await logSecurityEvent('presentation_link_cancelled', { user, detail: { id: b.id, name: r.name } });
      return Response.json(r);
    }
    if (b.action === 'dismiss') {
      const r = await dismissDeckRequest(REGION, Number(b.id));
      await logSecurityEvent('presentation_request_dismissed', { user, detail: { id: b.id } });
      return Response.json(r);
    }
    if (b.action === 'send') {
      const to = String(b.to ?? '').trim().slice(0, 160);
      const r = await sendDeckLink(REGION, Number(b.id), {
        to, greeting_name: String(b.greeting_name ?? '').trim().slice(0, 40), message: String(b.message ?? '').slice(0, 2000),
        by: user!.email });
      await logSecurityEvent('presentation_link_emailed', { user, detail: { id: b.id, name: r.name, to } });
      return Response.json(r);
    }
    if (b.action === 'expiry') {
      const r = await setDeckLinkExpiry(REGION, Number(b.id), days(b.days));
      await logSecurityEvent('presentation_link_changed', { user, detail: { id: b.id, name: r.name, days: days(b.days) || 'never' } });
      return Response.json(r);
    }
    const name = String(b.name ?? '').trim().slice(0, 120);
    if (!name) return Response.json({ detail: 'Type who the link is for.' }, { status: 422 });
    const requestId = Number(b.request_id) > 0 ? Number(b.request_id) : undefined;
    // The presentation the link opens on ('' = the index). Traceability checks it against its served decks.
    const startDeck = String(b.start_deck ?? '').trim().toLowerCase().slice(0, 60);
    const r = await createDeckLink(REGION, {
      name, days: days(b.days), internal: !!b.internal, created_by: user!.email, request_id: requestId,
      ...(startDeck ? { start_deck: startDeck } : {}) });
    await logSecurityEvent('presentation_link_created', {
      user, detail: { id: r.id, name, days: days(b.days) || 'never', internal: !!b.internal,
        start_deck: (r.start_deck as string) || 'index' } });
    return Response.json(r);
  } catch (e) {
    return fail(e);
  }
}
