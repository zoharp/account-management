/**
 * Shapes of the master-DB rows this app touches.
 * Column names track `MD files/SCHEMA.md` §10, §18, §19 in the QMS repo.
 */

export interface PlatformUser {
  id: number;
  email: string;
  display_name: string | null;
  role: 'admin' | 'user' | string;
  auth_method?: string | null;
  last_login_at?: string | null;
  /** The Orcanos identity join key — see `sql/002_orcanos_identity.sql`. */
  orcanos_user_name?: string | null;
  orcanos_account?: string | null;
}

/** The non-secret columns of `accounts` — no `*_encrypted` column ever leaves the server. */
/**
 * GDPR data residency. Decides three things at once for a tenant: which
 * Supabase region its own project is created in, which traceability Fly app
 * holds its row, and which LLM endpoint its AI calls may use.
 *
 * **Immutable after provisioning** — see `sql/003_account_region.sql` and
 * `lib/regions.ts`.
 */
export type DataRegion = 'us' | 'eu';

export interface AccountRow {
  id: string;
  account_name: string;
  is_active: boolean;
  /** Absent before sql/007 — a missing key means the module's default (module-catalog.ts). */
  regulatory_modules?: Partial<Record<RegulatoryModuleKey, boolean>> | null;
  /** Absent on a row written before 003_account_region.sql — read as 'us'. */
  region?: DataRegion | null;
  created_at?: string | null;
  updated_at?: string | null;

  // Legacy pair, kept in sync with vector_db_* by the QMS backend
  db_type?: string | null;
  db_host?: string | null;
  db_name?: string | null;
  db_user?: string | null;
  connection_string?: string | null;

  // Orcanos SQL Server (customer's own, read-only)
  orcanos_db_type?: string | null;
  orcanos_db_host?: string | null;
  orcanos_db_name?: string | null;
  orcanos_db_user?: string | null;
  orcanos_connection_string?: string | null;

  // Orcanos REST API
  orcanos_api_url?: string | null;
  orcanos_username?: string | null;

  // Vector DB (the provisioned Supabase project)
  vector_db_type?: string | null;
  vector_db_host?: string | null;
  vector_db_name?: string | null;
  vector_db_user?: string | null;
  vector_connection_string?: string | null;
}

export interface AccountListRow extends AccountRow {
  total_cost_usd: number;
  total_tokens: number;
}

/** The modules an account can be licensed for. See `lib/modules.ts`. */
/**
 * Ask Paul's regulatory sub-modules. Unlike the others they have no licence in the
 * traceability instance: the switch is `accounts.regulatory_modules` (master DB,
 * sql/007), read by Ask Paul on every request. See `module-catalog.ts` for defaults.
 */
export type RegulatoryModuleKey = 'fda_510k' | 'mdsap' | 'standards';

export type ModuleKey =
  | 'ask_paul'
  | 'trace'
  | 'training'
  | 'review'
  | 'supplier_portal'
  | 'assets'
  | 'defects'
  | 'multi_language'
  | 'home'
  | 'risk'
  | 'integrations'
  | 'github'
  | 'ado'
  | 'bom'
  | 'sbom'
  | RegulatoryModuleKey;

/**
 * `null` means the source that owns this module has no row for this tenant —
 * rendered as a dash, never as an unticked box. Unknown is not the same as off.
 */
export type AccountModules = Record<ModuleKey, boolean | null>;

/** Staff label for filtering — Customer unless someone set another. List + labels: `ACCOUNT_KINDS` in `lib/account-kind-key.ts`. */
export type AccountKind = 'customer' | 'demo' | 'partner' | 'sandbox';

/** One row of the merged list: the master half, the traceability half, or both. */
export interface MergedAccountRow {
  /** Stable React key. The master uuid when there is one, else `trace:<tenant>`. */
  key: string;
  account_name: string;
  /** Orcanos `Virtual_dir`. The merge key — see `lib/modules.ts`. */
  tenant: string | null;
  /** Customer / Demo / Partner / Sandbox — keyed on `tenant` (else the lower-cased name). Missing = customer. */
  kind: AccountKind;

  // ── master `accounts` half — every field null for a traceability-only tenant
  id: string | null;
  db_type: string | null;
  /**
   * Whether a vector database is configured for this account. Ask Paul is the
   * only module that needs one, and it cannot be licensed without it — see
   * `ASK_PAUL_NEEDS_DB` in `lib/modules.ts`. False for a traceability-only
   * tenant, which has no master row at all.
   */
  has_database: boolean;
  is_active: boolean | null;
  created_at: string | null;
  orcanos_api_url: string | null;
  total_cost_usd: number;
  total_tokens: number;

  /**
   * Where this customer's data actually is.
   *
   * Two independent sources can answer, and they are NOT equally authoritative:
   *
   *  - `master`    — `accounts.region`, what the console recorded at creation.
   *  - `instance`  — which regional traceability app the `account_access` row was
   *                  read from. This is the **ground truth** for a traceability
   *                  customer: it is where their panels, snapshots and quiz
   *                  attempts physically live.
   *
   * Most tenants have no master row at all, so the instance is usually the only
   * answer — which is why the list reads it rather than the master column.
   */
  region: DataRegion | null;
  region_source: 'master' | 'instance' | null;
  /**
   * True when master and the instance disagree about where this customer is.
   *
   * ⚠️ It means one of them is lying, and the console cannot tell which. Either
   * the data was moved and master was not updated, or master was edited and the
   * data never moved. Rendered as a loud warning rather than being resolved
   * silently, because picking a winner here is exactly how a residency claim
   * becomes false while still looking consistent.
   */
  region_mismatch: boolean;

  // ── traceability `account_access` half
  trace_present: boolean;
  trace_allow_access: boolean | null;
  trace_allow_ai: boolean | null;
  trace_allow_add: boolean | null;
  /** The Ask Paul (QMS AI) licence — absent column reads as licensed, per `moduleFlag`. */
  trace_allow_ask_paul: boolean | null;
  /** What this tenant is called inside Ask Paul; '' means "send the tenant name". */
  trace_ask_paul_account: string;
  trace_note: string;
  trace_cost_usd: number;
  trace_tokens: number;
  trace_ai_provider: string;

  modules: AccountModules;
}

/** Why the traceability half of the list is (or isn't) there. */
export interface TraceSourceStatus {
  available: boolean;
  /** False when the instance predates the per-module columns (< 3.23.0). */
  supports_modules: boolean;
  /** False when the instance predates `allow_ask_paul` (< 3.27.0) — a later column than the above. */
  supports_ask_paul: boolean;
  /** False when the instance predates `allow_bom` (< 3.46.0). BOM is opt-in, so absent reads as OFF. */
  supports_bom: boolean;
  /** False when the instance predates `allow_review` (< 4.8.0). Doc Review is opt-in, so absent reads as OFF. */
  supports_review: boolean;
  /** False when the instance predates `allow_risk` (< 4.12.0). Risk is opt-in, so absent reads as OFF. */
  supports_risk: boolean;
  /** False when the instance predates `allow_integrations` (< 4.25.0). Opt-in, so absent reads as OFF. */
  supports_integrations: boolean;
  /** False when the instance predates `allow_github` (< 4.28.0). Opt-in, so absent reads as OFF. */
  supports_github: boolean;
  /** False when the instance predates `allow_azure_devops` (traceability-matrix 2026-11-09). Opt-in, so absent reads as OFF. */
  supports_azure_devops: boolean;
  /** False when the instance predates `allow_supplier_portal` (traceability-matrix 2026-11-12). Opt-in, so absent reads as OFF. */
  supports_supplier_portal: boolean;
  /** False when the instance predates `allow_multi_language` (traceability-matrix 2026-11-12). Opt-in, so absent reads as OFF. */
  supports_multi_language: boolean;
  /** False when the instance predates `allow_home` (traceability-matrix 2026-11-13). Opt-in, so absent reads as OFF. */
  supports_home: boolean;
  /** False when the instance predates `allow_assets` (traceability-matrix 5.1.0). Opt-in, so absent reads as OFF. */
  supports_assets: boolean;
  /** False when the instance predates `allow_defects` (traceability-matrix 6.2.0). Opt-in, so absent reads as OFF. */
  supports_defects: boolean;
  /** False when the instance predates `allow_sbom` (< 4.30.0). Opt-in, so absent reads as OFF. */
  supports_sbom: boolean;
  /** Which instance answered — shown in the UI so local-vs-Fly is never a guess. */
  url: string | null;
  /** The active traceability environment (Fly + SQLite / AWS Staging / AWS Production). */
  environment: { key: string; label: string; db: 'sqlite' | 'postgres' } | null;
  /** The Traceability link users open, per region, in the active environment. null = none there. */
  app_urls: Record<DataRegion, string | null>;
  message: string;
}

export interface LlmKeyStatus {
  id: string;
  engine: string;
  expires_at: string | null;
  last_test_status: string | null;
  last_test_error: string | null;
  updated_at: string | null;
}

export interface UsageLogRow {
  id: number;
  account_id: string;
  account_name: string;
  repository_id: number | null;
  repository_name: string | null;
  action: string;
  conversation_name: string | null;
  tokens: number | null;
  cost_usd: number | string | null;
  created_at: string;
}

export interface AuditLogRow {
  id: number;
  event_type: string;
  account_name: string | null;
  actor_user_id: number | null;
  actor_email: string | null;
  success: boolean;
  detail: Record<string, unknown>;
  created_at: string;
}

/** `{success: null}` means "nothing configured to test" — rendered as a neutral note. */
export interface ConnectionTestResult {
  success: boolean | null;
  message?: string;
  error?: string;
}

export interface AuthMethodOption {
  type: 'google' | 'office365' | 'local';
  client_id?: string;
  tenant?: string;
  /** Google `hd` — only accounts of this Workspace domain are offered (1.18.0). */
  hosted_domain?: string;
  password_policy?: Record<string, unknown>;
}

/** One step of a provisioning job, as stored in `account_provisioning.state`. */
export type ProvisionState =
  | 'creating_project'
  | 'waiting_healthy'
  | 'fetching_keys'
  | 'running_schema'
  | 'saving_account'
  | 'done'
  | 'error';

export interface ProvisionJob {
  id: string;
  account_name: string;
  project_ref: string | null;
  state: ProvisionState;
  project_status: string | null;
  message: string | null;
  account_id: string | null;
  created_at: string;
  updated_at: string;
}

/** ISO 27001 Annex A control status themes, in display order. */
export type Iso27001Theme = 'Organizational' | 'People' | 'Physical' | 'Technological';

/** Automated scan status, from the `compliance-audit` Claude skill's check registry. */
export type Iso27001Status = 'pass' | 'partial' | 'fail' | 'blocked' | 'not_applicable';

/** One row of `iso27001_controls` — see `sql/005_iso27001_controls.sql`. */
export interface Iso27001ControlRow {
  id: string;
  system_name: string;
  control_id: string;
  title: string;
  theme: Iso27001Theme;
  status: Iso27001Status;
  check_ids: string[];
  evidence: string | null;
  last_checked: string | null;

  resolved: boolean;
  resolution_answer: string | null;
  resolution_evidence_link: string | null;
  resolved_status: Iso27001Status | null;
  resolved_by: number | null;
  resolved_at: string | null;

  created_at: string;
  updated_at: string;
}

/** One imported `compliance-audit` run — `iso27001_audit_runs`, sql/006. Immutable. */
export interface Iso27001AuditRun {
  id: string;
  system_name: string;
  framework: string;
  run_date: string;
  source: 'seed' | 'import' | string;
  imported_by: number | null;
  imported_by_email: string | null;
  control_count: number;
  summary: Partial<Record<Iso27001Status, number>>;
  created_at: string;
}

/** A control as one run saw it — `iso27001_run_controls`, sql/006. */
export interface Iso27001RunControl {
  run_id: string;
  control_id: string;
  title: string;
  theme: Iso27001Theme;
  status: Iso27001Status;
  check_ids: string[];
  evidence: string | null;
}

/** One saved operator answer — `iso27001_control_notes`, sql/006. Append-only. */
export interface Iso27001ControlNote {
  id: string;
  system_name: string;
  control_id: string;
  run_id: string | null;
  answer: string;
  evidence_link: string | null;
  asserted_status: Iso27001Status | null;
  resolved: boolean;
  author_id: number | null;
  author_email: string | null;
  created_at: string;
}

/** One system the ISO 27001 screen can show controls for. */
export interface Iso27001System {
  key: string;
  label: string;
}

/** One row of the disaster-recovery / backup status screen. See `lib/backups.ts`. */
export interface BackupStatusRow {
  /** Stable React key: the account uuid, or `'master'` for the platform project. */
  key: string;
  account_name: string;
  /** True for the one row that is the platform/master Supabase project, not a tenant. */
  is_master: boolean;
  region: DataRegion | null;
  project_ref: string | null;
  /** False when this account has no Supabase project at all (no `vector_db_host`). */
  has_project: boolean;
  available: boolean;
  pitr_enabled: boolean;
  last_backup_at: string | null;
  backup_count: number;
  error: string | null;
}
