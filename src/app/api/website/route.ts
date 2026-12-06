/**
 * GET /api/website?region=us|eu&path=/product-<slug>.html&days=30&area=eu|us|il|other — visits to the marketing site
 * (homepage + every product page), proxied from traceability-matrix `/api/admin/site/stats`.
 * Platform staff only. Read-only, so no audit entry.
 */

import { requirePlatformStaff } from '@/lib/session';
import { getSiteStats, traceRegions, TraceApiError } from '@/lib/trace';
import type { DataRegion } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const { error } = await requirePlatformStaff();
  if (error) return error;
  const url = new URL(req.url);
  const regions = await traceRegions();
  if (!regions.length) {
    return Response.json({ detail: 'Traceability is not connected in the active environment (see the Environment screen).' }, { status: 503 });
  }
  const want = url.searchParams.get('region') as DataRegion | null;
  const region = want && regions.includes(want) ? want : regions[0];
  const raw = url.searchParams.get('path') || '';
  const path = /^\/(orcanos-traceability-matrix|product-[a-z0-9-]{1,40})\.html$/.test(raw) ? raw : '';
  const days = Math.max(1, Math.min(3650, Number(url.searchParams.get('days')) || 30));
  try {
    const area = ['eu', 'us', 'il', 'other'].includes(url.searchParams.get('area') || '') ? url.searchParams.get('area')! : '';
    const data = await getSiteStats(region, path, days, area);
    return Response.json({ region, regions, ...data });
  } catch (e) {
    const status = e instanceof TraceApiError ? e.status : 502;
    return Response.json({ detail: e instanceof Error ? e.message : String(e), region, regions },
      { status: status === 404 ? 501 : status });
  }
}
