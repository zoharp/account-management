/**
 * PUT /api/accounts/modules — license or unlicense ONE module for one account.
 *
 * Every module's licence lives where its runtime reads it (see `lib/modules.ts`):
 *
 *   trace     → trace `account_access.allow_trace`
 *   training  → trace `account_access.allow_training`
 *   bom       → trace `account_access.allow_bom` (opt-in; absent reads as OFF, needs 3.46.0)
 *   review    → trace `account_access.allow_review` (Doc Review; opt-in, needs 4.8.0)
 *   risk      → trace `account_access.allow_risk` (Risk Management; opt-in, needs 4.12.0)
 *   ado       → trace `account_access.allow_azure_devops` (Azure DevOps connector; opt-in, traceability-matrix 2026-11-09)
 *   supplier_portal → trace `account_access.allow_supplier_portal` (Supplier Portal, QMS module; opt-in, traceability-matrix 2026-11-12)
 *   multi_language  → trace `account_access.allow_multi_language` (UI language picker, off = English only; opt-in, traceability-matrix 2026-11-12)
 *   home            → trace `account_access.allow_home` (the Home landing page; opt-in, traceability-matrix 2026-11-13)
 *   assets          → trace `account_access.allow_assets` (Asset Management, QMS module; opt-in, traceability-matrix 5.1.0, 2026-11-26)
 *   defects         → trace `account_access.allow_defects` (Defects, ALM module; opt-in, traceability-matrix 6.2.0, 2026-12-11)
 *   ask_paul  → BOTH master `accounts.is_active` AND trace `allow_ask_paul`
 *
 * ## Why Ask Paul writes two systems
 *
 * They are two halves of one switch, and neither alone is "off":
 *
 *   is_active = 0        QMS AI's backend 403s every request — the app is dead
 *   allow_ask_paul = 0   only hides the hand-off button inside traceability;
 *                        the app still works if you go to it directly
 *
 * Before 2026-08-29 these were two separate controls in this console (a Status
 * pill and a module pill), which meant "deactivating" an account still left
 * Ask Paul reachable. One pill now writes both, so off means off. There is no
 * Status column any more — `is_active` is not a platform gate and never was
 * (INTERNAL_TRACE_MERGE.md §4.4); it is Ask Paul's half of this switch.
 *
 * **Partial writes are reported, never hidden.** The two systems have no shared
 * transaction, so if the second write fails the response says exactly which half
 * landed and answers non-2xx. The client reloads either way — the truth is what
 * the two sources now say, not what we asked for.
 *
 * Sits beside the dynamic `api/accounts/[id]` — Next resolves the static
 * segment first, which is what makes it reachable. Do not rename it to
 * something that looks like an id (CLAUDE.md, "Route precedence").
 */

import { requireAccess } from '@/lib/session';
import { pgGet, pgPatch } from '@/lib/supabase';
import { coerceRegion, DEFAULT_REGION } from '@/lib/regions';
import { logSecurityEvent } from '@/lib/audit';
import { askPaulDatabaseExists, ASK_PAUL_NEEDS_DB } from '@/lib/modules';
import {
  listTraceAccounts,
  newTraceAccountRow,
  saveTraceAccount,
  supportsAskPaul,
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
  TraceApiError,
} from '@/lib/trace';
import { isRegulatoryModule, REGULATORY_DEFAULTS } from '@/lib/module-catalog';
import type { DataRegion, ModuleKey, RegulatoryModuleKey } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Which region a NEW `account_access` row belongs in.
 *
 * Master is the authority, so an account with a master row is created in the
 * region that row records. A **trace-only tenant has no master row and therefore
 * no residency decision on file** — it falls back to US, which is where the only
 * instance that could have been holding it is. That is a statement about the
 * present, not a guess about the customer: an EU tenant must be created through
 * the create form, which is the one place a region can actually be chosen.
 */
async function regionForNewRow(accountId: string | null | undefined): Promise<DataRegion> {
  if (!accountId) return DEFAULT_REGION;
  const rows = await pgGet<Array<{ region?: string | null }>>(
    `accounts?id=eq.${encodeURIComponent(accountId)}&select=region`,
  );
  return coerceRegion(rows[0]?.region);
}

const MODULE_KEYS: ModuleKey[] = [
  'ask_paul',
  'trace',
  'training',
  'review',
  'supplier_portal',
  'assets',
  'multi_language',
  'home',
  'risk',
  'defects',
  'integrations',
  'github',
  'ado',
  'bom',
  'sbom',
  'fda_510k',
  'mdsap',
  'standards',
];

/** The `account_access` column each module is licensed by. */
const MODULE_COLUMN: Record<
  Exclude<ModuleKey, RegulatoryModuleKey>,
  'allow_ask_paul' | 'allow_trace' | 'allow_training' | 'allow_review' | 'allow_risk' | 'allow_integrations' | 'allow_github' | 'allow_azure_devops' | 'allow_supplier_portal' | 'allow_assets' | 'allow_defects' | 'allow_multi_language' | 'allow_home' | 'allow_bom' | 'allow_sbom'
> = {
  ask_paul: 'allow_ask_paul',
  trace: 'allow_trace',
  training: 'allow_training',
  review: 'allow_review',
  risk: 'allow_risk',
  integrations: 'allow_integrations',
  github: 'allow_github',
  ado: 'allow_azure_devops',
  supplier_portal: 'allow_supplier_portal',
  assets: 'allow_assets',
  defects: 'allow_defects',
  multi_language: 'allow_multi_language',
  home: 'allow_home',
  bom: 'allow_bom',
  sbom: 'allow_sbom',
};

export async function PUT(req: Request) {
  const { user, error } = await requireAccess('change');
  if (error) return error;

  const body = (await req.json().catch(() => ({}))) as {
    module?: string;
    enabled?: boolean;
    account_id?: string | null;
    tenant?: string | null;
  };

  const module = body.module as ModuleKey;
  if (!MODULE_KEYS.includes(module)) {
    return Response.json({ detail: `Unknown module '${body.module}'` }, { status: 400 });
  }
  const enabled = Boolean(body.enabled);

  const tenant = (body.tenant ?? '').trim().toLowerCase();

  // ── Regulatory sub-modules (510(k), MDSAP, Standards): master only.
  // The switch is `accounts.regulatory_modules` (sql/007) and nothing else — Ask Paul reads
  // it per request and answers 403 for a hidden module. No traceability write is involved,
  // so none of the trace checks below apply. The jsonb is read-modify-written so toggling
  // one module never drops another's explicit setting.
  if (isRegulatoryModule(module)) {
    if (!body.account_id) {
      return Response.json(
        { detail: 'This tenant has no master account record, so there is nowhere to store the switch.' },
        { status: 409 },
      );
    }
    try {
      const rows = await pgGet<Array<{ regulatory_modules?: Record<string, boolean> | null }>>(
        `accounts?id=eq.${encodeURIComponent(body.account_id)}&select=regulatory_modules`,
      );
      if (!rows.length) return Response.json({ detail: 'Account not found' }, { status: 404 });
      const next = { ...(rows[0].regulatory_modules ?? {}), [module]: enabled };
      await pgPatch(`accounts?id=eq.${encodeURIComponent(body.account_id)}`, {
        regulatory_modules: next,
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const missing = /regulatory_modules|42703|PGRST204/i.test(msg);
      await logSecurityEvent('account_module_changed', {
        user,
        accountName: tenant || undefined,
        success: false,
        detail: { module, enabled, account_id: body.account_id, error: msg },
      });
      return Response.json(
        {
          detail: missing
            ? 'The master database has no regulatory_modules column yet — run sql/007_regulatory_modules.sql first.'
            : msg,
        },
        { status: missing ? 409 : 502 },
      );
    }
    await logSecurityEvent('account_module_changed', {
      user,
      accountName: tenant || undefined,
      detail: {
        module,
        enabled,
        account_id: body.account_id,
        source: 'master',
        default: REGULATORY_DEFAULTS[module as RegulatoryModuleKey],
      },
    });
    return Response.json({ ok: true, module, enabled });
  }

  // ── Ask Paul: the master half first, because it is the real kill switch.
  // A tenant with only one of the two halves present is the NORMAL case here —
  // 12 of the 15 accounts are trace-only — so a missing half is skipped, not an
  // error. Only a write that was attempted and failed is an error.
  if (module === 'ask_paul') {
    const wrote: string[] = [];

    // Licensing Ask Paul for an account with no vector database hands users a
    // button into an app that has nowhere to read from — and both halves of the
    // licence look correctly set, so nothing downstream can report it.
    // Unlicensing is never blocked: an account whose database was removed still
    // has to be switchable off.
    if (enabled && !(await askPaulDatabaseExists({ accountId: body.account_id, tenant }))) {
      return Response.json({ detail: ASK_PAUL_NEEDS_DB }, { status: 409 });
    }

    if (body.account_id) {
      await pgPatch(`accounts?id=eq.${encodeURIComponent(body.account_id)}`, {
        is_active: enabled,
      });
      wrote.push('the QMS AI account');
    }

    if (tenant && (await traceConfigured())) {
      try {
        const rows = await listTraceAccounts();
        const current = rows.find((r) => r.account.toLowerCase() === tenant);
        if (!supportsAskPaul(rows)) {
          throw new TraceApiError(
            'this traceability instance predates the Ask Paul licence (needs 3.27.0) and ' +
              'would have silently discarded the flag',
            409,
          );
        }
        // Deliberately NOT created here, unlike the traceability-owned modules
        // below. A new allowlist row is licensed for nothing, and a row that can
        // sign in but reaches no module is the state the invariant on that path
        // exists to prevent — Ask Paul is a separate app and does not count as
        // one. License Traceability or Training first; that creates the row.
        if (!current) {
          throw new TraceApiError(
            `'${tenant}' is not in the traceability allowlist, so there is no hand-off to ` +
              `license. Turn on Traceability or Training first — that adds the tenant`,
            404,
          );
        }
        await saveTraceAccount(current, { allow_ask_paul: enabled ? 1 : 0 });
        wrote.push('the traceability hand-off');
      } catch (e) {
        const half = e instanceof Error ? e.message : String(e);
        await logSecurityEvent('account_module_changed', {
          user,
          accountName: tenant,
          success: false,
          detail: { module, enabled, tenant, wrote, error: half },
        });
        // Say exactly which half landed. Reporting a clean failure here while
        // master is already flipped is the one outcome that would mislead.
        return Response.json(
          {
            detail: wrote.length
              ? `${enabled ? 'Licensed' : 'Unlicensed'} ${wrote.join(' and ')}, but the ` +
                `traceability hand-off was NOT changed: ${half}. The two are now out of step.`
              : `Traceability was not updated: ${half}`,
            partial: wrote,
          },
          { status: e instanceof TraceApiError && e.status !== 401 ? e.status : 502 },
        );
      }
    }

    if (!wrote.length) {
      return Response.json(
        {
          detail:
            'This account has neither a master record nor a traceability allowlist entry, ' +
            'so there is nothing to license.',
        },
        { status: 409 },
      );
    }

    await logSecurityEvent('account_module_changed', {
      user,
      accountName: tenant || undefined,
      detail: { module, enabled, tenant, account_id: body.account_id, wrote },
    });
    return Response.json({ ok: true, module, enabled, wrote });
  }

  // ── traceability-owned modules
  if (!tenant) {
    return Response.json(
      {
        detail:
          'This account has no Orcanos tenant, so its traceability licence cannot be located. ' +
          'Set the account’s Orcanos API URL first.',
      },
      { status: 409 },
    );
  }
  if (!(await traceConfigured())) {
    return Response.json(
      { detail: 'Traceability is not connected in the active environment (see the Environment screen).' },
      { status: 503 },
    );
  }

  try {
    const rows = await listTraceAccounts();

    // Refuse rather than write blind. The trace API has no PATCH — a save
    // rewrites the whole row — so writing to an instance that has no module
    // columns would succeed, drop the flag on the floor, and report success.
    // That silent-discard shape is exactly what this repo's audit path got
    // wrong once already; do not repeat it.
    // (Ask Paul returned above and runs the equivalent `supportsAskPaul` check
    // there — its column landed in 3.27.0, four releases later than these two.)
    if (!supportsModules(rows)) {
      return Response.json(
        {
          detail:
            'This traceability instance predates per-module licences and would silently ' +
            'discard the change. Deploy traceability-matrix 3.23.0 first.',
        },
        { status: 409 },
      );
    }

    // ── The tenant has no allowlist row yet.
    //
    // Licensing a module CREATES it. This used to be a 404, which made an
    // account with no `account_access` row a dead end: the row is what lets a
    // tenant sign in to traceability at all, and the only thing that could
    // create one was the create form — so an account that missed it there (an
    // older create form, a failed trace write, a row added straight to master)
    // could only be fixed on the trace instance's own /admin page. Creating it
    // here is the same act the create form performs, keyed the same way.
    //
    // Unlicensing is still a 404: there is no row, so the tenant already reaches
    // nothing and there is nothing to revoke. It is not reachable from the UI
    // either — a dash toggles to ON.
    // BOM's column landed in 3.46.0. An older instance would accept the write,
    // rebuild the row without it, and answer 200 — a licence reported as granted
    // that no user can reach.
    if (module === 'bom' && !supportsBom(rows)) {
      return Response.json(
        {
          detail:
            'This traceability instance predates the BOM licence and would silently discard ' +
            'the change. Deploy traceability-matrix 3.46.0 first.',
        },
        { status: 409 },
      );
    }

    // Doc Review's column landed in 4.8.0 — same silent-discard shape as BOM.
    if (module === 'review' && !supportsReview(rows)) {
      return Response.json(
        {
          detail:
            'This traceability instance predates the Doc Review licence and would silently ' +
            'discard the change. Deploy traceability-matrix 4.8.0 first.',
        },
        { status: 409 },
      );
    }

    // Risk Management's column landed in 4.12.0 — same again.
    if (module === 'risk' && !supportsRisk(rows)) {
      return Response.json(
        {
          detail:
            'This traceability instance predates the Risk Management licence and would silently ' +
            'discard the change. Deploy traceability-matrix 4.12.0 first.',
        },
        { status: 409 },
      );
    }

    // The GitHub connector's column landed in 4.28.0 — same again.
    if (module === 'github' && !supportsGithub(rows)) {
      return Response.json(
        {
          detail:
            'This traceability instance predates the GitHub licence and would silently discard ' +
            'the change. Deploy traceability-matrix 4.28.0 first.',
        },
        { status: 409 },
      );
    }

    // The Azure DevOps connector's column landed in traceability-matrix 2026-11-09 — same again.
    if (module === 'ado' && !supportsAzureDevops(rows)) {
      return Response.json(
        {
          detail:
            'This traceability instance predates the Azure DevOps licence and would silently ' +
            'discard the change. Deploy the traceability-matrix Azure DevOps release (2026-11-09) first.',
        },
        { status: 409 },
      );
    }

    // The Supplier Portal's column landed in traceability-matrix 2026-11-12 — same again.
    if (module === 'supplier_portal' && !supportsSupplierPortal(rows)) {
      return Response.json(
        {
          detail:
            'This traceability instance predates the Supplier Portal licence and would silently ' +
            'discard the change. Deploy the traceability-matrix Supplier Portal release (2026-11-12) first.',
        },
        { status: 409 },
      );
    }

    // And Defects' (traceability-matrix 6.2.0, 2026-12-11).
    if (module === 'defects' && !supportsDefects(rows)) {
      return Response.json(
        {
          detail:
            'This traceability instance predates the Defects licence and would silently ' +
            'discard the change. Deploy traceability-matrix 6.2.0 (Defects) first.',
        },
        { status: 409 },
      );
    }

    // And Asset Management's (traceability-matrix 5.1.0, 2026-11-26).
    if (module === 'assets' && !supportsAssets(rows)) {
      return Response.json(
        {
          detail:
            'This traceability instance predates the Asset Management licence and would silently ' +
            'discard the change. Deploy traceability-matrix 5.1.0 (Asset Management) first.',
        },
        { status: 409 },
      );
    }

    // So did the Home page's (2026-11-13).
    if (module === 'home' && !supportsHome(rows)) {
      return Response.json(
        {
          detail:
            'This traceability instance predates the Home page licence and would silently ' +
            'discard the change. Deploy the traceability-matrix Home page release (2026-11-13) first.',
        },
        { status: 409 },
      );
    }

    // So did Multi-language's — same again.
    if (module === 'multi_language' && !supportsMultiLanguage(rows)) {
      return Response.json(
        {
          detail:
            'This traceability instance predates the Multi-language licence and would silently ' +
            'discard the change. Deploy the traceability-matrix Multi-language release (2026-11-12) first.',
        },
        { status: 409 },
      );
    }

    // The Software BOM's column landed in 4.30.0 — same again.
    if (module === 'sbom' && !supportsSbom(rows)) {
      return Response.json(
        {
          detail:
            'This traceability instance predates the Software BOM licence and would silently ' +
            'discard the change. Deploy traceability-matrix 4.30.0 first.',
        },
        { status: 409 },
      );
    }

    // Integrations (Jira)'s column landed in 4.25.0 — same again.
    if (module === 'integrations' && !supportsIntegrations(rows)) {
      return Response.json(
        {
          detail:
            'This traceability instance predates the Integrations (Jira) licence and would ' +
            'silently discard the change. Deploy traceability-matrix 4.25.0 first.',
        },
        { status: 409 },
      );
    }

    const current = rows.find((r) => r.account.toLowerCase() === tenant);
    if (!current && !enabled) {
      return Response.json(
        {
          detail:
            `Tenant '${tenant}' is not in the traceability allowlist, so it holds no licence ` +
            `to remove.`,
        },
        { status: 404 },
      );
    }

    // A new row starts licensed for nothing (`newTraceAccountRow`) — the module
    // being switched on is the only one it gets. On an existing row exactly one
    // flag changes; every other column travels back as it arrived, so a column
    // added on the trace side (as `ask_paul_account` was in 3.27.0) is preserved
    // without a change here.
    const base = current ?? newTraceAccountRow(tenant, await regionForNewRow(body.account_id));
    const changes = { [MODULE_COLUMN[module]]: enabled ? 1 : 0 };
    const next = { ...base, ...changes };

    // Same invariant the trace admin page enforces in the browser and its API
    // does not enforce at all: an account with no module can sign in and reach
    // nothing. Turning the last one off is two clicks from here, so it is
    // checked on this path too, not only in the settings dialog.
    // An absent trace/training column reads as licensed, matching `_modules_of`;
    // an absent BOM column reads as NOT licensed. A BOM-only tenant is a real
    // licence. Ask Paul is not part of this: it is a separate app, so holding it
    // alone is still not a module anyone can sign in to.
    if (!hasReachableModule(next)) {
      return Response.json(
        {
          detail:
            `'${tenant}' would be left with no module and could sign in to nothing. ` +
            'License Traceability, Training, Doc Review, Risk or BOM first.',
        },
        { status: 400 },
      );
    }

    await saveTraceAccount(base, changes);

    await logSecurityEvent('account_module_changed', {
      user,
      accountName: tenant,
      detail: {
        module,
        enabled,
        tenant,
        source: 'traceability',
        // Adding a tenant to the allowlist grants sign-in; it is a bigger act
        // than flipping one of its flags and is recorded as such.
        created_allowlist_entry: !current,
      },
    });
    return Response.json({ ok: true, module, enabled, created: !current });
  } catch (e) {
    const status = e instanceof TraceApiError ? e.status : 500;
    return Response.json(
      { detail: e instanceof Error ? e.message : String(e) },
      { status: status === 401 ? 502 : status },
    );
  }
}
