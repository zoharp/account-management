/**
 * GET  /api/accounts  — the account list, with cost totals.
 * POST /api/accounts  — start provisioning a new account (returns a job).
 *
 * Ports `GET /admin/accounts` and `POST /admin/accounts` from backend/api.py.
 * Both answer 404 to a caller with no console access — see `requireAccess` (GET needs View,
 * POST needs Create, and Create + Ask Paul when it provisions a database).
 */

import { requireAccess } from '@/lib/session';
import { can } from '@/lib/console-access-key';
import { accountCiFilter, isUniqueViolation, pgGet, pgPost, pgRpc } from '@/lib/supabase';
import { encryptSecret } from '@/lib/crypto';
import { normalizeOrcanosUrl } from '@/lib/orcanos';
import { traceTenantForAccount } from '@/lib/orcanos-url';
import {
  findResumableJob,
  ProvisioningError,
  resumeWithPayload,
  startProvisioning,
  toJobView,
} from '@/lib/provisioning';
import { logSecurityEvent } from '@/lib/audit';
import { mergeAccounts } from '@/lib/modules';
import { kindKeyOf } from '@/lib/account-kind-key';
import { listAccountKinds } from '@/lib/account-kind';
import { NEW_ACCOUNT_REGULATORY } from '@/lib/module-catalog';
import { DEFAULT_REGION, parseRegion } from '@/lib/regions';
import { activeTraceEnv } from '@/lib/trace-env';
import {
  findTraceAccount,
  listTraceAccounts,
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
  TraceApiError,
  traceConfigured,
  traceRegions,
  upsertRegionDirectory,
  upsertTraceModules,
  type TraceAccountRow,
} from '@/lib/trace';
import type { AccountListRow, ModuleKey, TraceSourceStatus } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface CostTotal {
  account_id: string;
  total_cost_usd: number | string | null;
  total_tokens: number | string | null;
}

export async function GET() {
  const { user, error } = await requireAccess('view');
  if (error) return error;
  void user;

  // `db_host` and `vector_db_host` are read only to answer "does this account
  // have a database at all" — `mergeAccounts` reduces them to `has_database` and
  // neither host reaches the browser. Both are non-secret regardless.
  const accounts = await pgGet<AccountListRow[]>(
    'accounts?select=id,account_name,region,db_type,db_host,vector_db_host,is_active,created_at,orcanos_api_url' +
      '&order=account_name.asc',
  );

  // `regulatory_modules` (sql/007) is read separately and tolerantly: selecting a column
  // that does not exist yet would 400 the whole list, and a blank Accounts page is a far
  // worse failure than three missing switches. Absent = each module's default.
  try {
    const flags = await pgGet<Array<{ id: string; regulatory_modules?: AccountListRow['regulatory_modules'] }>>(
      'accounts?select=id,regulatory_modules',
    );
    const byId = new Map(flags.map((f) => [f.id, f.regulatory_modules ?? null]));
    for (const a of accounts) a.regulatory_modules = byId.get(a.id) ?? null;
  } catch {
    /* migration 007 not applied yet */
  }

  // The RPC aggregates every account in one call. A failure here must not blank
  // the list — the QMS version swallows it the same way and shows zeros.
  let totalsById = new Map<string, CostTotal>();
  try {
    const totals = await pgRpc<CostTotal[]>('account_cost_totals', {});
    totalsById = new Map((totals ?? []).map((t) => [t.account_id, t]));
  } catch (e) {
    console.error('[GET /api/accounts] cost totals lookup failed:', e);
  }

  for (const acct of accounts) {
    const t = totalsById.get(acct.id);
    acct.total_cost_usd = Math.round(Number(t?.total_cost_usd ?? 0) * 1e6) / 1e6;
    acct.total_tokens = Number(t?.total_tokens ?? 0) || 0;
  }

  // The traceability half. Treated exactly like the cost RPC above: a failure
  // degrades the list to its QMS AI half rather than failing the page. The two
  // systems are independent and one being down is not an outage of the other.
  let traceRows: TraceAccountRow[] = [];
  const trace: TraceSourceStatus = {
    available: false,
    supports_modules: false,
    supports_ask_paul: false,
    supports_bom: false,
    supports_review: false,
    supports_risk: false,
    supports_integrations: false,
    supports_github: false,
    supports_azure_devops: false,
    supports_supplier_portal: false,
    supports_multi_language: false,
    supports_home: false,
    supports_assets: false,
    supports_defects: false,
    supports_sbom: false,
    url: null,
    environment: null,
    app_urls: { us: null, eu: null },
    message: '',
  };
  try {
    const env = await activeTraceEnv();
    trace.environment = { key: env.key, label: env.label, db: env.db };
    trace.url = env.regions.us.api_url ?? env.regions.eu.api_url;
    trace.app_urls = { us: env.regions.us.app_url, eu: env.regions.eu.app_url };
  } catch (e) {
    console.error('[GET /api/accounts] could not read the traceability environment:', e);
  }

  if (!(await traceConfigured().catch(() => false))) {
    trace.message =
      `Traceability is not connected in the active environment` +
      `${trace.environment ? ` (${trace.environment.label})` : ''}. ` +
      'Set its admin API URL and password on the Environment screen.';
  } else {
    try {
      traceRows = await listTraceAccounts();
      trace.available = true;
      trace.supports_modules = supportsModules(traceRows);
      trace.supports_ask_paul = supportsAskPaul(traceRows);
      trace.supports_bom = supportsBom(traceRows);
      trace.supports_review = supportsReview(traceRows);
      trace.supports_risk = supportsRisk(traceRows);
      trace.supports_integrations = supportsIntegrations(traceRows);
      trace.supports_github = supportsGithub(traceRows);
      trace.supports_azure_devops = supportsAzureDevops(traceRows);
      trace.supports_supplier_portal = supportsSupplierPortal(traceRows);
      trace.supports_multi_language = supportsMultiLanguage(traceRows);
      trace.supports_home = supportsHome(traceRows);
      trace.supports_assets = supportsAssets(traceRows);
      trace.supports_defects = supportsDefects(traceRows);
      trace.supports_sbom = supportsSbom(traceRows);
      if (!trace.supports_modules) {
        // Production Fly is 3.21.0 and has no allow_trace / allow_training.
        // `moduleFlag()` reads their absence as licensed (fail-open, matching
        // access_control._modules_of), so say so rather than showing ticks that
        // look like stored decisions.
        trace.message =
          'This traceability instance predates per-module licences (needs 3.23.0) — ' +
          'every module shows as licensed for every listed account.';
      } else if (!trace.supports_ask_paul) {
        // 3.23–3.26: the other two columns are real, allow_ask_paul is not.
        trace.message =
          'This traceability instance predates the Ask Paul licence (needs 3.27.0) — ' +
          'Ask Paul shows as licensed for every listed account.';
      } else if (!trace.supports_bom) {
        // 3.27–3.45: every other column is real, allow_bom is not. BOM is opt-in,
        // so it reads as off everywhere — correct, but not yet switchable.
        trace.message =
          'This traceability instance predates the BOM licence (needs 3.46.0) — BOM cannot be ' +
          'licensed until it is deployed.';
      } else if (!trace.supports_review) {
        // 3.46–4.7: every other column is real, allow_review is not (opt-in, reads as off).
        trace.message =
          'This traceability instance predates the Doc Review licence (needs 4.8.0) — Doc Review ' +
          'cannot be licensed until it is deployed.';
      } else if (!trace.supports_risk) {
        // 4.8–4.11: every other column is real, allow_risk is not (opt-in, reads as off).
        trace.message =
          'This traceability instance predates the Risk Management licence (needs 4.12.0) — Risk ' +
          'cannot be licensed until it is deployed.';
      } else if (!trace.supports_integrations) {
        // 4.12–4.24: every other column is real, allow_integrations is not (opt-in, reads as off).
        trace.message =
          'This traceability instance predates the Integrations (Jira) licence (needs 4.25.0) — ' +
          'Jira cannot be licensed until it is deployed.';
      }
    } catch (e) {
      trace.message = e instanceof Error ? e.message : String(e);
      // Name the instance that actually failed — the default is the US URL,
      // which mislabelled an EU outage on 2026-09-24.
      if (e instanceof TraceApiError && e.url) trace.url = e.url;
      console.error('[GET /api/accounts] traceability lookup failed:', e);
    }
  }

  // Never fails the list — an unreadable store reads as "everyone is a Customer".
  const kinds = await listAccountKinds();

  return Response.json({
    accounts: mergeAccounts(accounts, traceRows, { traceAvailable: trace.available }).map((r) => ({
      ...r,
      kind: kinds[kindKeyOf(r)] ?? 'customer',
    })),
    trace,
  });
}

export async function POST(req: Request) {
  const { user, access, error } = await requireAccess('create');
  if (error) return error;

  const raw = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const body = raw as Record<string, string | undefined>;
  const accountName = (body.account_name ?? '').trim();
  if (!accountName) return Response.json({ detail: 'Missing: account_name' }, { status: 400 });

  const existing = await pgGet<Array<{ id: string }>>(
    `accounts?account_name=${accountCiFilter(accountName)}&select=id`,
  );
  if (existing.length) {
    return Response.json({ detail: `Account '${accountName}' already exists` }, { status: 409 });
  }

  // A name being free in `accounts` is not the same as it being free. On the
  // provisioning path the `accounts` row is written by `tickSavingAccount`
  // minutes later, once the Supabase project is healthy — until then the name
  // is spoken for by a job row and by nothing else. Two operators creating
  // 'acme' a minute apart would both pass the check above, and the second one
  // bills a second Supabase project for a row that
  // `accounts_account_name_lower_key` will then refuse to insert.
  const inFlight = await pgGet<Array<{ id: string; state: string }>>(
    `account_provisioning?account_name=${accountCiFilter(accountName)}` +
      `&state=not.in.(done,error)&select=id,state`,
  ).catch((e) => {
    // The table is optional-ish — it postdates the QMS schema and the migration
    // may not be applied. Losing this check degrades to the old behaviour; it
    // must not block a create that would otherwise succeed.
    console.error('[POST /api/accounts] in-flight job lookup failed:', e);
    return [] as Array<{ id: string; state: string }>;
  });
  if (inFlight.length) {
    return Response.json(
      {
        detail:
          `An account named '${accountName}' is already being provisioned ` +
          `(job ${inFlight[0].id}, at '${inFlight[0].state}'). Wait for it to finish or fail, ` +
          `then create the account again if it did not land.`,
      },
      { status: 409 },
    );
  }

  // ── Data residency ──────────────────────────────────────────────────────
  //
  // Absent means 'us', matching the column default and where every account
  // created before residency existed actually lives. A PRESENT value is checked
  // strictly: a typo must be refused, never coerced, because the whole point of
  // this field is that nothing downstream can tell a wrong region from a right
  // one (see lib/regions.ts).
  const region = raw.region === undefined ? DEFAULT_REGION : parseRegion(raw.region);
  if (!region) {
    return Response.json(
      { detail: `Unknown region '${String(raw.region)}'. Expected 'us' or 'eu'.` },
      { status: 400 },
    );
  }

  // Creating an EU account with no EU traceability instance configured would
  // write its `account_access` row into the US SQLite — an EU tenant's data in
  // the US, recorded in master as living in the EU, with nothing anywhere
  // reporting the contradiction. That is the precise failure this whole feature
  // exists to prevent, so it is refused rather than half-done.
  // Same for US since 1.13.0: AWS Staging is EU-only, so a US account created while staging is
  // active has no instance to hold its row. (With NO environment configured at all, a US create
  // still goes ahead without a trace row — the pre-1.13.0 behaviour.)
  const liveRegions = await traceRegions();
  if (!liveRegions.includes(region) && (region === 'eu' || liveRegions.length > 0)) {
    return Response.json(
      {
        detail:
          `The ${region.toUpperCase()} region is not available: the active traceability environment has no ` +
          `${region.toUpperCase()} instance configured (Environment screen), so there is nowhere to hold this ` +
          'tenant. Switch environment or add that region first.',
      },
      { status: 400 },
    );
  }

  // Any secret typed into the create form is encrypted before it is persisted
  // on the job row, so plaintext never rests anywhere.
  const payload: Record<string, string> = {
    orcanos_db_host: (body.orcanos_db_host ?? '').trim(),
    orcanos_db_name: (body.orcanos_db_name ?? '').trim(),
    orcanos_db_user: (body.orcanos_db_user ?? '').trim(),
    orcanos_api_url: body.orcanos_api_url ? normalizeOrcanosUrl(body.orcanos_api_url) : '',
    orcanos_username: (body.orcanos_username ?? '').trim(),
  };
  if (body.orcanos_db_password) {
    payload.orcanos_db_password_encrypted = encryptSecret(body.orcanos_db_password);
  }
  if (body.orcanos_api_password) {
    payload.orcanos_api_password_encrypted = encryptSecret(body.orcanos_api_password);
  }

  // ── No-database accounts ────────────────────────────────────────────────
  //
  // Provisioning a Supabase project is only needed by **Ask Paul**, which is
  // the one module with a per-tenant vector database. Traceability and Training
  // read from the traceability instance's own SQLite and need nothing here, so
  // requiring a database to create an account made every account wait on the
  // slowest, most failure-prone step for a capability most of them do not use.
  //
  // This path writes the master row directly and licences the modules. The
  // database can be added later — `PATCH /api/accounts/:id` already edits every
  // vector column, and Ask Paul stays unlicensed until it is.
  const provision = raw.provision === true || raw.provision === 'true';
  // Creating the database bills a Supabase project — its own permission (1.15.0). The Ask Paul
  // tab's "Create Ask Paul database" for a traceability-only tenant also comes through here.
  if (provision && !can(access, 'ask_paul')) {
    return Response.json(
      { detail: 'Your console access does not include creating Ask Paul databases. Create the account without a database.' },
      { status: 403 },
    );
  }
  const modules = (raw.modules ?? {}) as Partial<Record<ModuleKey, boolean>>;

  // Ask Paul is the one module that needs the database, so licensing it on an
  // account that will not have one produces a hand-off into an app with nothing
  // behind it. The form disables the tick; this is the boundary that enforces it.
  if (modules.ask_paul && !provision) {
    return Response.json(
      {
        detail:
          'Ask Paul cannot be licensed for an account with no database. Tick ' +
          '“Provision a dedicated Supabase database”, or create the account without ' +
          'Ask Paul and license it once its database exists.',
      },
      { status: 400 },
    );
  }

  // ── One tenant, one account ─────────────────────────────────────────────
  //
  // The list joins master to traceability on the tenant, not the name. A unique
  // `account_name` therefore does not stop the console showing two rows for one
  // name: a second master account deriving the same tenant, or the tenant
  // already living in the OTHER region's instance, both surface as a duplicate
  // (one of them "TRACE ONLY"). Refused here, before anything is written or
  // billed. A tenant already in the SAME region is fine — that is adopting a
  // traceability-only tenant, which is what creating its master row is for.
  {
    const { tenant } = traceTenantForAccount({
      orcanosApiUrl: payload.orcanos_api_url || null,
      accountName,
    });
    const others = await pgGet<Array<{ account_name: string; orcanos_api_url: string | null }>>(
      'accounts?select=account_name,orcanos_api_url',
    );
    const clash = others.find(
      (a) =>
        traceTenantForAccount({ orcanosApiUrl: a.orcanos_api_url, accountName: a.account_name })
          .tenant.toLowerCase() === tenant.toLowerCase(),
    );
    if (clash) {
      return Response.json(
        {
          detail:
            `Account '${clash.account_name}' already uses the Orcanos tenant '${tenant}'. ` +
            `One tenant can have only one account — edit that account instead.`,
        },
        { status: 409 },
      );
    }

    let existing: TraceAccountRow | null = null;
    try {
      existing = await findTraceAccount(tenant);
    } catch (e) {
      // An unreachable instance must not block every create; the licence write
      // later reports it. The cross-region clash is then caught by nothing, so log.
      console.error('[POST /api/accounts] tenant region lookup failed:', e);
    }
    if (existing?.region && existing.region !== region) {
      return Response.json(
        {
          detail:
            `The Orcanos tenant '${tenant}' already exists in the ` +
            `${existing.region.toUpperCase()} traceability instance. Create the account in ` +
            `that region, or move the tenant first.`,
        },
        { status: 409 },
      );
    }
  }

  if (!provision) {
    // `accounts` inherits four NOT NULL columns with no default from QMS —
    // `db_type`, `db_name`, `db_user`, `db_password_encrypted` — the legacy
    // half of the vector-DB pair. The provisioning path fills them from the
    // project it just created; an account with no database has nothing to put
    // there, and omitting them is a 23502 not_null_violation.
    //
    // Empty string, not a sentinel, and deliberately not a schema change:
    // `accounts` is shared with the running QMS, and this codebase already
    // treats an empty secret as "not configured" (`orcanosTestLogin` returns
    // `{success: null}` on one, which renders as a neutral note rather than a
    // failure). A sentinel like 'none' would have to be taught to every reader.
    // Making the columns nullable is the cleaner fix and needs QMS to agree.
    const row: Record<string, unknown> = {
      account_name: accountName,
      region,
      // NOT active. `is_active` is Ask Paul's kill switch and nothing else reads
      // it (lib/modules.ts), so creating a database-less account active would
      // switch on half of the very licence this route refuses above. It flips
      // when the account gets a database and Ask Paul is licensed — from the
      // pill, or from the Status switch in the account editor.
      is_active: false,
      db_type: '',
      db_name: '',
      db_user: '',
      db_password_encrypted: '',
      regulatory_modules: NEW_ACCOUNT_REGULATORY,
    };
    // Only non-empty values from the form: writing '' over a supplied value
    // would blank it, and the UI reads '' as "configured, empty".
    for (const [k, v] of Object.entries(payload)) if (v) row[k] = v;

    let created: { id: string; account_name: string };
    try {
      const inserted = await pgPost<Array<{ id: string; account_name: string }>>('accounts', row);
      created = inserted[0];
    } catch (e) {
      // The unique index caught what the check above raced with — another
      // create for the same name landed in between. Same answer as the
      // pre-check, so the operator sees "already exists" either way.
      if (isUniqueViolation(e)) {
        return Response.json(
          { detail: `Account '${accountName}' already exists` },
          { status: 409 },
        );
      }
      return Response.json(
        { detail: `Could not create the account: ${e instanceof Error ? e.message : String(e)}` },
        { status: 500 },
      );
    }

    // `account_access` is keyed on the Orcanos tenant, not on the master account
    // name — `traceTenantForAccount` decides which and says how.
    const { tenant, from } = traceTenantForAccount({
      orcanosApiUrl: payload.orcanos_api_url,
      accountName,
    });

    await logSecurityEvent('account_created', {
      user,
      accountName,
      detail: {
        account_id: created?.id,
        provisioned: false,
        region,
        modules,
        tenant,
        tenant_from: from,
      },
    });

    // The allowlist row is written even when no module was ticked, and this is
    // the whole point: it is the ONLY row a tenant can get from this console.
    // `PUT /api/accounts/modules` used to 404 on a tenant with no row, so an
    // account created without one was unreachable in traceability and could not
    // be fixed from here — it had to be added on the trace instance's own
    // /admin page. A row with every module at 0 is licensed for nothing, which
    // is exactly what an untouched create form means, and is one pill click
    // away from being useful.
    //
    // The licences live in the traceability instance, which shares no
    // transaction with master. Master is written first (above) and a failure
    // here is reported as a partial success naming which half landed — the same
    // contract as the module pills (see INTERNAL_TRACE_MERGE.md §4.4).
    try {
      await upsertTraceModules(tenant, modules, region);
    } catch (e) {
      return Response.json(
        {
          account: created,
          detail:
            `Account '${accountName}' was created, but its traceability allowlist entry was ` +
            `not written (tenant '${tenant}'): ${e instanceof Error ? e.message : String(e)}. ` +
            `Until it exists this tenant cannot sign in to traceability — retry from the ` +
            `account's module pills.`,
        },
        { status: 502 },
      );
    }

    // The residency signpost, in every region. Deliberately after the licences
    // and deliberately non-fatal: it grants nothing (see `upsertRegionDirectory`),
    // so a region that missed it gives this tenant a worse error message if they
    // ever land on the wrong address — it never affects whether they can sign in.
    const { failed } = await upsertRegionDirectory(tenant, region);

    return Response.json(
      {
        account: created,
        tenant,
        tenant_from: from,
        ...(failed.length
          ? {
              warning:
                `The account was created, but the data-region signpost could not be written ` +
                `to: ${failed.join(', ')}. If this tenant opens the wrong region's address ` +
                `they will be told the account does not exist instead of being redirected. ` +
                `Re-save the account to retry.`,
            }
          : {}),
      },
      { status: 201 },
    );
  }

  try {
    // The licences ride along on the job row and are written by its final step,
    // after the `accounts` row exists. Writing them here instead would licence a
    // tenant whose provisioning may still fail — and Ask Paul, the only module
    // that can be ticked on this path, is exactly the one that would then point
    // at a database that was never created.
    // A failed earlier attempt for this name already made the Supabase project.
    // Finish that one: a fresh start would ask Supabase for a second project
    // with the same name, which it refuses, and the first stays billed.
    const resumable = await findResumableJob(accountName);
    if (resumable) {
      let job;
      try {
        job = await resumeWithPayload(resumable, { ...payload, modules }, region);
      } catch (e) {
        if (e instanceof ProvisioningError) {
          return Response.json({ detail: e.message }, { status: 409 });
        }
        throw e;
      }
      await logSecurityEvent('account_provisioning_retried', {
        user,
        accountName,
        detail: { job_id: job.id, project_ref: job.project_ref, resumed_at: job.state, region },
      });
      return Response.json({ job: toJobView(job) }, { status: 202 });
    }

    const job = await startProvisioning(accountName, { ...payload, modules }, user.email, region);
    await logSecurityEvent('account_provisioning_started', {
      user,
      accountName,
      detail: { job_id: job.id, project_ref: job.project_ref, region },
    });
    return Response.json({ job: toJobView(job) }, { status: 202 });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    // The most common cause by far is the migration not having been applied.
    if (/account_provisioning/.test(message)) {
      return Response.json(
        {
          detail:
            'The account_provisioning table is missing. Run sql/001_account_provisioning.sql ' +
            'against the master database, then try again.',
        },
        { status: 500 },
      );
    }
    return Response.json({ detail: message }, { status: 500 });
  }
}
