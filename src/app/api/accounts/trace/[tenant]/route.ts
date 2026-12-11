/**
 * The traceability-matrix per-account settings, proxied.
 *
 *   GET    — the tenant's allowlist row + the AI engine catalog
 *   PUT    — save the access flags, module licences and note
 *   DELETE — remove the tenant from the allowlist
 *
 * Everything here is a thin, authenticated pass-through to that app's
 * `/api/admin/*`. It is deliberately a proxy and not a reimplementation: the
 * trace app owns its SQLite (single writer, see its Critical Note #17) and owns
 * the meaning of these flags. What this layer adds is the platform staff gate,
 * the master audit trail, and the two invariants below that its own admin page
 * enforces only in the browser.
 *
 * Sits beside the dynamic `api/accounts/[id]` — `trace` is a static segment and
 * Next resolves those first (CLAUDE.md, "Route precedence").
 */

import { requireAccess, requirePlatformStaff } from '@/lib/session';
import { logSecurityEvent } from '@/lib/audit';
import { pgGet } from '@/lib/supabase';
import {
  askPaulDatabaseExists,
  hasAskPaulDatabase,
  tenantOf,
  ASK_PAUL_NEEDS_DB,
} from '@/lib/modules';
import {
  deleteTraceAccount,
  getTraceEngine,
  listTraceAccounts,
  saveTraceAccount,
  supportsBom,
  supportsReview,
  supportsRisk,
  supportsIntegrations,
  supportsGithub,
  supportsAzureDevops,
  supportsSupplierPortal,
  supportsMultiLanguage,
  supportsHome,
  supportsAssets,
  supportsDefects,
  supportsSbom,
  supportsModules,
  hasReachableModule,
  traceConfigured,
  traceRegionOf,
  TraceApiError,
  type TraceAccountRow,
} from '@/lib/trace';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function notConnected() {
  return Response.json(
    { detail: 'Traceability is not connected in the active environment (see the Environment screen).' },
    { status: 503 },
  );
}

function failed(e: unknown) {
  const status = e instanceof TraceApiError ? e.status : 500;
  return Response.json(
    { detail: e instanceof Error ? e.message : String(e) },
    // A 401 from the trace API is OUR misconfiguration, not the caller's.
    { status: status === 401 ? 502 : status },
  );
}

export async function GET(_req: Request, ctx: { params: Promise<{ tenant: string }> }) {
  const { error } = await requireAccess('view');
  if (error) return error;
  if (!(await traceConfigured())) return notConnected();

  const { tenant } = await ctx.params;
  const name = tenant.toLowerCase();

  try {
    const rows = await listTraceAccounts();
    const row = rows.find((r) => r.account.toLowerCase() === name) ?? null;

    // The catalog is what makes the provider/model pickers real rather than a
    // hardcoded guess that drifts from ai_provider.py. A failure is not fatal —
    // the flags half of the screen is still usable without it.
    // Asked of the instance that holds this tenant — the two regions are
    // separate deployments and can be on different versions, so a catalog from
    // the wrong one would offer models the tenant's own instance cannot run.
    // Skipped entirely when no instance has the tenant; there is nothing to
    // configure yet, and the flags half of the screen still renders.
    let engine = null;
    try {
      if (row?.region) engine = await getTraceEngine(row.region);
    } catch (e) {
      console.error(`[GET /api/accounts/trace/${name}] engine catalog failed:`, e);
    }

    // What this tenant is called in the master DB — i.e. the value QMS AI's
    // `X-Account` header carries and `account_llm_keys` is keyed on. The trace
    // app stores its own copy in `ask_paul_account` because it cannot see the
    // master DB; this console can see both, so it is the only place the two can
    // actually be checked against each other. Non-fatal if it fails.
    let masterAccountName: string | null = null;
    // Whether that master account has a vector database, which is what decides
    // if Ask Paul may be licensed at all (`ASK_PAUL_NEEDS_DB`). Read here rather
    // than in the browser: the hosts never need to leave the server.
    let masterHasDatabase = false;
    try {
      const masters = await pgGet<
        Array<{
          account_name: string;
          orcanos_api_url: string | null;
          db_host: string | null;
          vector_db_host: string | null;
        }>
      >('accounts?select=account_name,orcanos_api_url,db_host,vector_db_host');
      const master = masters.find((m) => tenantOf(m) === name) ?? null;
      masterAccountName = master?.account_name ?? null;
      masterHasDatabase = master ? hasAskPaulDatabase(master) : false;
    } catch (e) {
      console.error(`[GET /api/accounts/trace/${name}] master name lookup failed:`, e);
    }

    return Response.json({
      tenant: name,
      row,
      engine,
      master_account_name: masterAccountName,
      master_has_database: masterHasDatabase,
      supports_modules: supportsModules(rows),
      supports_bom: supportsBom(rows),
      supports_review: supportsReview(rows),
      supports_risk: supportsRisk(rows),
      supports_integrations: supportsIntegrations(rows),
      supports_github: supportsGithub(rows),
      supports_azure_devops: supportsAzureDevops(rows),
      supports_supplier_portal: supportsSupplierPortal(rows),
      supports_multi_language: supportsMultiLanguage(rows),
      supports_home: supportsHome(rows),
      supports_assets: supportsAssets(rows),
      supports_defects: supportsDefects(rows),
      supports_sbom: supportsSbom(rows),
    });
  } catch (e) {
    return failed(e);
  }
}

export async function PUT(req: Request, ctx: { params: Promise<{ tenant: string }> }) {
  const { user, error } = await requireAccess('change');
  if (error) return error;
  if (!(await traceConfigured())) return notConnected();

  const { tenant } = await ctx.params;
  const name = tenant.toLowerCase();
  const body = (await req.json().catch(() => ({}))) as Partial<Record<string, unknown>>;

  const flag = (key: string, fallback: number): number => {
    const v = body[key];
    return v === undefined ? fallback : v ? 1 : 0;
  };

  try {
    const rows = await listTraceAccounts();
    const current = rows.find((r) => r.account.toLowerCase() === name);
    const creating = !current;

    if (!supportsModules(rows) && (body.allow_trace !== undefined || body.allow_training !== undefined)) {
      // Writing a module flag to an instance that has no such column succeeds
      // and drops it, because the trace API rewrites the whole row from a
      // pydantic model that has never heard of it. Refuse rather than report a
      // save that did not happen.
      return Response.json(
        {
          detail:
            'This traceability instance predates per-module licences and would silently ' +
            'discard the change. Deploy traceability-matrix 3.23.0 first.',
        },
        { status: 409 },
      );
    }

    if (!supportsBom(rows) && body.allow_bom !== undefined) {
      // Same silent-discard shape as above, for the column added in 3.46.0.
      return Response.json(
        {
          detail:
            'This traceability instance predates the BOM licence and would silently discard ' +
            'the change. Deploy traceability-matrix 3.46.0 first.',
        },
        { status: 409 },
      );
    }

    if (!supportsReview(rows) && body.allow_review !== undefined) {
      // Same again for Doc Review, added in 4.8.0.
      return Response.json(
        {
          detail:
            'This traceability instance predates the Doc Review licence and would silently ' +
            'discard the change. Deploy traceability-matrix 4.8.0 first.',
        },
        { status: 409 },
      );
    }

    if (!supportsRisk(rows) && body.allow_risk !== undefined) {
      // And for Risk Management, added in 4.12.0.
      return Response.json(
        {
          detail:
            'This traceability instance predates the Risk Management licence and would silently ' +
            'discard the change. Deploy traceability-matrix 4.12.0 first.',
        },
        { status: 409 },
      );
    }

    if (!supportsIntegrations(rows) && body.allow_integrations !== undefined) {
      // And for Integrations (Jira), added in 4.25.0.
      return Response.json(
        {
          detail:
            'This traceability instance predates the Integrations (Jira) licence and would ' +
            'silently discard the change. Deploy traceability-matrix 4.25.0 first.',
        },
        { status: 409 },
      );
    }

    if (!supportsGithub(rows) && body.allow_github !== undefined) {
      // And for the GitHub connector, added in 4.28.0.
      return Response.json(
        {
          detail:
            'This traceability instance predates the GitHub licence and would silently discard ' +
            'the change. Deploy traceability-matrix 4.28.0 first.',
        },
        { status: 409 },
      );
    }

    if (!supportsAzureDevops(rows) && body.allow_azure_devops !== undefined) {
      // And for the Azure DevOps connector, added in traceability-matrix 2026-11-09.
      return Response.json(
        {
          detail:
            'This traceability instance predates the Azure DevOps licence and would silently ' +
            'discard the change. Deploy the traceability-matrix Azure DevOps release (2026-11-09) first.',
        },
        { status: 409 },
      );
    }

    if (!supportsSupplierPortal(rows) && body.allow_supplier_portal !== undefined) {
      // And for the Supplier Portal, added in traceability-matrix 2026-11-12.
      return Response.json(
        {
          detail:
            'This traceability instance predates the Supplier Portal licence and would silently ' +
            'discard the change. Deploy the traceability-matrix Supplier Portal release (2026-11-12) first.',
        },
        { status: 409 },
      );
    }

    if (!supportsMultiLanguage(rows) && body.allow_multi_language !== undefined) {
      // And for Multi-language, added in traceability-matrix 2026-11-12.
      return Response.json(
        {
          detail:
            'This traceability instance predates the Multi-language licence and would silently ' +
            'discard the change. Deploy the traceability-matrix Multi-language release (2026-11-12) first.',
        },
        { status: 409 },
      );
    }

    if (!supportsHome(rows) && body.allow_home !== undefined) {
      // And for the Home page, added in traceability-matrix 2026-11-13.
      return Response.json(
        {
          detail:
            'This traceability instance predates the Home page licence and would silently ' +
            'discard the change. Deploy the traceability-matrix Home page release (2026-11-13) first.',
        },
        { status: 409 },
      );
    }

    if (!supportsAssets(rows) && body.allow_assets !== undefined) {
      // And for Asset Management, added in traceability-matrix 5.1.0 (2026-11-26).
      return Response.json(
        {
          detail:
            'This traceability instance predates the Asset Management licence and would silently ' +
            'discard the change. Deploy traceability-matrix 5.1.0 (Asset Management) first.',
        },
        { status: 409 },
      );
    }

    if (!supportsDefects(rows) && body.allow_defects !== undefined) {
      // And for Defects, added in traceability-matrix 6.2.0 (2026-12-11).
      return Response.json(
        {
          detail:
            'This traceability instance predates the Defects licence and would silently ' +
            'discard the change. Deploy traceability-matrix 6.2.0 (Defects) first.',
        },
        { status: 409 },
      );
    }

    if (!supportsSbom(rows) && body.allow_sbom !== undefined) {
      // And for the Software BOM, added in 4.30.0.
      return Response.json(
        {
          detail:
            'This traceability instance predates the Software BOM licence and would silently ' +
            'discard the change. Deploy traceability-matrix 4.30.0 first.',
        },
        { status: 409 },
      );
    }

    // A row this app has never seen starts from the trace API's own defaults,
    // which are the fail-open ones. Everything else starts from what is stored.
    //
    // Deliberately NOT `newTraceAccountRow()` (which starts licensed for
    // nothing): this dialog sends every flag explicitly, so these are only
    // fallbacks for fields the payload omits, whereas a row created from the
    // create form or a single module pill has only that one stated opinion.
    const base: TraceAccountRow = current ?? {
      account: name,
      allow_access: 1,
      allow_ai: 0,
      allow_add: 1,
      allow_trace: 1,
      allow_training: 1,
      // The trace API's own default for this column is 0 — BOM is opt-in.
      allow_bom: 0,
      // Doc Review is opt-in too.
      allow_review: 0,
      // So is Risk Management.
      allow_risk: 0,
      // And Integrations (Jira).
      allow_integrations: 0,
      allow_github: 0,
      allow_azure_devops: 0,
      // And the Supplier Portal + Multi-language (2026-11-12).
      allow_supplier_portal: 0,
      allow_multi_language: 0,
      // And the Home page (2026-11-13).
      allow_home: 0,
      // And Asset Management (5.1.0).
      allow_assets: 0,
      // And Defects (6.2.0).
      allow_defects: 0,
      // And the Software BOM.
      allow_sbom: 0,
      allow_ask_paul: 1,
      ask_paul_account: '',
      note: '',
    };

    const changes: Partial<TraceAccountRow> = {
      allow_access: flag('allow_access', base.allow_access),
      allow_ai: flag('allow_ai', base.allow_ai),
      allow_add: flag('allow_add', base.allow_add ?? 1),
      allow_trace: flag('allow_trace', base.allow_trace ?? 1),
      allow_training: flag('allow_training', base.allow_training ?? 1),
      // Absent → keep what is stored, and absent-and-unstored → 0 (opt-in).
      allow_bom: flag('allow_bom', base.allow_bom ?? 0),
      allow_review: flag('allow_review', base.allow_review ?? 0),
      allow_risk: flag('allow_risk', base.allow_risk ?? 0),
      allow_integrations: flag('allow_integrations', base.allow_integrations ?? 0),
      allow_github: flag('allow_github', base.allow_github ?? 0),
      allow_azure_devops: flag('allow_azure_devops', base.allow_azure_devops ?? 0),
      allow_supplier_portal: flag('allow_supplier_portal', base.allow_supplier_portal ?? 0),
      allow_multi_language: flag('allow_multi_language', base.allow_multi_language ?? 0),
      allow_home: flag('allow_home', base.allow_home ?? 0),
      allow_assets: flag('allow_assets', base.allow_assets ?? 0),
      allow_defects: flag('allow_defects', base.allow_defects ?? 0),
      allow_sbom: flag('allow_sbom', base.allow_sbom ?? 0),
      allow_ask_paul: flag('allow_ask_paul', base.allow_ask_paul ?? 1),
      note: typeof body.note === 'string' ? body.note : (base.note ?? ''),
    };
    if (typeof body.ask_paul_account === 'string') {
      changes.ask_paul_account = body.ask_paul_account.trim();
    }

    const next = { ...base, ...changes };

    // Same rule as the create form and the list pill: Ask Paul is the one module
    // with a per-tenant database and cannot be licensed without one. Checked only
    // when this save turns it ON — a tenant that already holds the flag can
    // always be saved, and turning it off must never be blocked.
    const askPaulWasOn = creating ? false : Boolean(base.allow_ask_paul ?? 1);
    if (next.allow_ask_paul && !askPaulWasOn) {
      if (!(await askPaulDatabaseExists({ tenant: name }))) {
        return Response.json({ detail: ASK_PAUL_NEEDS_DB }, { status: 409 });
      }
    }

    // The trace admin page refuses this in the browser and the API does not
    // check it at all, so it has to be enforced here too: an account with no
    // module can sign in and reach nothing, which looks like a broken app
    // rather than a licensing decision.
    if (!hasReachableModule(next)) {
      return Response.json(
        { detail: 'An account needs at least one module — Traceability, Training, Doc Review, Risk or BOM.' },
        { status: 400 },
      );
    }

    await saveTraceAccount(base, changes);
    await logSecurityEvent(creating ? 'trace_account_created' : 'trace_account_updated', {
      user,
      accountName: name,
      detail: { ...next, note: undefined },
    });
    return Response.json({ ok: true, tenant: name, row: next as TraceAccountRow });
  } catch (e) {
    return failed(e);
  }
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ tenant: string }> }) {
  const { user, error } = await requirePlatformStaff();
  if (error) return error;
  if (!(await traceConfigured())) return notConnected();

  const { tenant } = await ctx.params;
  const name = tenant.toLowerCase();

  try {
    // Deleted from the instance that actually holds it. `traceRegionOf` 404s
    // when no region does, which is the right answer for a delete: there is
    // nothing to remove, and issuing the call against a default region would
    // report success for a row that was never there.
    await deleteTraceAccount(name, await traceRegionOf(name));
    await logSecurityEvent('trace_account_deleted', { user, accountName: name });
    return Response.json({
      ok: true,
      // Same consequence the trace admin page warns about in its confirm dialog.
      // It costs nothing to repeat and it is the part people forget.
      warning: `Anyone signed in to traceability from '${name}' will be signed out on their next action.`,
    });
  } catch (e) {
    return failed(e);
  }
}
