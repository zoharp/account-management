/**
 * GET /api/security?region=us|eu — every security control of the traceability app (rate limits,
 * sign-in throttles, lockouts, upload caps, quotas, alerts) with the number in force, and which
 * accounts / addresses are near or at a limit. Proxied from traceability-matrix
 * `/api/admin/security/controls`. Platform staff only. Read-only, so no audit entry.
 */

import { requirePlatformStaff } from '@/lib/session';
import { getSecurityControls, traceRegions, TraceApiError } from '@/lib/trace';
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
  try {
    const data = await getSecurityControls(region);
    return Response.json({ region, regions, ...data });
  } catch (e) {
    const status = e instanceof TraceApiError ? e.status : 502;
    return Response.json({ detail: e instanceof Error ? e.message : String(e), region, regions },
      { status: status === 404 ? 501 : status });
  }
}
