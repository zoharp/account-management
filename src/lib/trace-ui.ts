/**
 * The browser-side shapes of the traceability admin API.
 *
 * Client-safe by construction — types and one pure helper, nothing that reaches
 * `node:crypto`, a service key or `lib/trace.ts` (CLAUDE.md, "What NOT to do").
 * They live here rather than inside one component because the tenant's trace row
 * is now read by three different tabs — Traceability, Ask Paul and LLM — each
 * owning a different slice of the same row.
 *
 * Mirrored from that app rather than reinvented, so the two stay diffable while
 * both exist.
 */

export interface TraceRow {
  account: string;
  allow_access: number;
  allow_ai: number;
  allow_add?: number;
  allow_trace?: number;
  allow_training?: number;
  /** BOM licence (3.46.0) — OPT-IN: read with `on(v, false)`, never plain `on(v)`. */
  allow_bom?: number;
  /** Doc Review licence (4.8.0) — OPT-IN: read with `on(v, false)`. */
  allow_review?: number;
  /** Risk Management licence (4.12.0) — OPT-IN: read with `on(v, false)`. */
  allow_risk?: number;
  /** Integrations (Jira) licence (4.25.0) — OPT-IN: read with `on(v, false)`. */
  allow_integrations?: number;
  /** GitHub connector licence (4.28.0) — OPT-IN: read with `on(v, false)`. */
  allow_github?: number;
  /** Azure DevOps connector licence (traceability-matrix, 2026-11-09) — OPT-IN: read with `on(v, false)`. */
  allow_azure_devops?: number;
  /** Supplier Portal licence (traceability-matrix, 2026-11-12) — OPT-IN: read with `on(v, false)`. */
  allow_supplier_portal?: number;
  /** Multi-language licence (traceability-matrix, 2026-11-12) — OPT-IN: read with `on(v, false)`. */
  allow_multi_language?: number;
  /** Home page licence (traceability-matrix, 2026-11-13) — OPT-IN: read with `on(v, false)`. */
  allow_home?: number;
  /** Asset Management licence (traceability-matrix 5.1.0) — OPT-IN: read with `on(v, false)`. */
  allow_assets?: number;
  /** Defects licence (traceability-matrix 6.2.0) — OPT-IN: read with `on(v, false)`. */
  allow_defects?: number;
  /** Software BOM licence (4.30.0) — OPT-IN: read with `on(v, false)`. */
  allow_sbom?: number;
  allow_ask_paul?: number;
  ask_paul_account?: string;
  note?: string;
  updated_at?: string;
  ai_cost_usd?: number;
  ai_calls?: number;
  ai_provider?: string;
  ai_model?: string;
  ai_has_key?: boolean;
}

export interface TraceEngine {
  catalog: {
    providers: Array<{ key: string; label: string }>;
    models: Record<string, string[]>;
    default_model: Record<string, string>;
    bedrock_env_key_present: boolean;
  };
  global_default: { provider: string; model: string; has_key: boolean };
}

export interface TraceUsageRow {
  created_at: string;
  user_id: string;
  source_label?: string;
  source: string;
  model: string;
  total_tokens: number;
  cost_usd: number;
  ok: number;
}

/** What `GET /api/accounts/trace/:tenant` answers with. */
export interface TraceSettingsResponse {
  row: TraceRow | null;
  engine: TraceEngine | null;
  supports_modules: boolean;
  /** False on an instance older than 3.46.0 — the BOM tick is hidden rather than silently dropped. */
  supports_bom: boolean;
  /** False on an instance older than 4.8.0 — the Doc Review tick is hidden rather than silently dropped. */
  supports_review: boolean;
  /** False on an instance older than 4.12.0 — the Risk tick is hidden rather than silently dropped. */
  supports_risk: boolean;
  /** False on an instance older than 4.25.0 — the Jira tick is hidden rather than silently dropped. */
  supports_integrations?: boolean;
  /** False on an instance older than 4.28.0 — the GitHub tick is hidden rather than silently dropped. */
  supports_github?: boolean;
  /** False on an instance older than traceability-matrix 2026-11-09 — the Azure DevOps tick is hidden rather than silently dropped. */
  supports_azure_devops?: boolean;
  /** False on an instance older than traceability-matrix 2026-11-12 — the Supplier Portal tick is hidden rather than silently dropped. */
  supports_supplier_portal?: boolean;
  /** False on an instance older than traceability-matrix 2026-11-12 — the Multi-language tick is hidden rather than silently dropped. */
  supports_multi_language?: boolean;
  /** False on an instance older than traceability-matrix 2026-11-13 — the Home page tick is hidden rather than silently dropped. */
  supports_home?: boolean;
  /** False on an instance older than traceability-matrix 5.1.0 — the Asset Management tick is hidden rather than silently dropped. */
  supports_assets?: boolean;
  /** False on an instance older than traceability-matrix 6.2.0 — the Defects tick is hidden rather than silently dropped. */
  supports_defects?: boolean;
  /** False on an instance older than 4.30.0 — the SBOM tick is hidden rather than silently dropped. */
  supports_sbom?: boolean;
  master_account_name: string | null;
  master_has_database: boolean;
  detail?: string;
}

/**
 * An absent flag is ON.
 *
 * A row written before a column existed reads as `undefined`, which the trace
 * app's `access_control._modules_of` treats as licensed. An account must never
 * lose a capability because a column was added around it — so `undefined` is
 * *licensed*, never *off*.
 */
export const on = (v: number | undefined, fallback = true) =>
  v === undefined ? fallback : Boolean(v);

/**
 * Copy of `ASK_PAUL_NEEDS_DB` in `lib/modules.ts`. **Not imported** — that module
 * reaches the Supabase service key and must never be pulled into a client
 * component. The server returns the real one on a refused save.
 */
export const ASK_PAUL_NEEDS_DB_HINT =
  'Ask Paul needs a Supabase database for this account and none is configured. ' +
  'Fill in the Vector DB section on this tab first.';
