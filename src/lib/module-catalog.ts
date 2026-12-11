/**
 * The module catalog — which modules exist and what they are called.
 *
 * Deliberately dependency-free and in its own file, for the same reason
 * `orcanos-url.ts` is: the accounts table renders this list, and `lib/modules.ts`
 * reaches `lib/trace.ts`, which reads the traceability admin password. Nothing
 * on that path may be pulled into a client bundle.
 *
 * Adding a module is an entry here plus a source that can answer for it.
 */

import type { ModuleKey, RegulatoryModuleKey } from './types';

export interface ModuleDef {
  key: ModuleKey;
  label: string;
  /** Which system owns this module's licence — see `lib/modules.ts`. */
  source: 'master' | 'trace';
}

/**
 * What a regulatory module reads as when `accounts.regulatory_modules` has no key for
 * it. 510(k) and MDSAP shipped to everyone, so absent = ON (applying sql/007 must not
 * take anything away); Standards is new, so absent = OFF until someone opens it.
 * Mirror of `REGULATORY_MODULE_DEFAULTS` in Ask Paul's backend/api.py.
 */
export const REGULATORY_DEFAULTS: Record<RegulatoryModuleKey, boolean> = {
  fda_510k: true,
  mdsap: true,
  standards: false,
};

/**
 * What a NEW account is created with — every regulatory module off until someone turns it
 * on. Written explicitly into the row rather than changing REGULATORY_DEFAULTS: those
 * defaults are what every existing account without a stored key reads as, here and in Ask
 * Paul, and flipping them would switch 510(k)/MDSAP off for all of them.
 */
export const NEW_ACCOUNT_REGULATORY: Record<RegulatoryModuleKey, boolean> = {
  fda_510k: false,
  mdsap: false,
  standards: false,
};

export function isRegulatoryModule(key: ModuleKey): key is RegulatoryModuleKey {
  return key in REGULATORY_DEFAULTS;
}

export const MODULES: readonly ModuleDef[] = [
  // Ask Paul IS the QMS AI app; `ask_paul_account` on the trace side is what a
  // tenant is called inside it (master `accounts.account_name`). Its licence is
  // `account_access.allow_ask_paul`, so all three modules now read from one
  // source and mean the same thing. Master `is_active` is the ACCOUNT gate and
  // belongs in the Status column, not here.
  { key: 'ask_paul', label: 'Ask Paul', source: 'trace' },
  // Multi-language (traceability-matrix, 2026-11-12), `account_access.allow_multi_language`.
  // Not a nav module: a platform feature licence for the trace app's UI language picker
  // (off = English only). OPT-IN: absent reads as OFF.
  { key: 'multi_language', label: 'Multi-language', source: 'trace' },
  // Home page (traceability-matrix, 2026-11-13), `account_access.allow_home`. The ranked to-do
  // landing page; it needs setting up per account, so it is OPT-IN: absent reads as OFF, and
  // off means "/" opens the first licensed module.
  { key: 'home', label: 'Home page', source: 'trace' },
  { key: 'trace', label: 'Traceability', source: 'trace' },
  { key: 'training', label: 'Training', source: 'trace' },
  // Doc Review (traceability-matrix 4.8.0), `account_access.allow_review`. OPT-IN
  // like BOM: the column defaults to 0 and an absent value reads as OFF.
  { key: 'review', label: 'Doc Review', source: 'trace' },
  // Supplier Portal (traceability-matrix, 2026-11-12), `account_access.allow_supplier_portal`.
  // A QMS module like Doc Review. OPT-IN: the column defaults to 0 and an absent value reads as OFF.
  { key: 'supplier_portal', label: 'Supplier Portal', source: 'trace' },
  // Asset Management (traceability-matrix 5.1.0, 2026-11-26), `account_access.allow_assets`.
  // A QMS module: equipment, calibration + PM, materials. OPT-IN: absent reads as OFF.
  { key: 'assets', label: 'Asset Management', source: 'trace' },
  // Risk Management (traceability-matrix 4.12.0), `account_access.allow_risk`. OPT-IN
  // like BOM and Doc Review.
  { key: 'risk', label: 'Risk', source: 'trace' },
  // Defects (traceability-matrix 6.2.0, 2026-12-11), `account_access.allow_defects`. An ALM module:
  // defect panels, kanban by workflow, charts. OPT-IN like Risk: absent reads as OFF.
  { key: 'defects', label: 'Defects', source: 'trace' },
  // Integrations — the Jira connector (traceability-matrix 4.25.0),
  // `account_access.allow_integrations`. OPT-IN like Risk. The Jira secrets are NOT
  // set here: each account enters its own on its Integrations screen (encrypted,
  // per account) — this is only the licence switch.
  { key: 'integrations', label: 'Jira', source: 'trace' },
  // The GitHub connector (traceability-matrix 4.28.0), `account_access.allow_github`. OPT-IN.
  // Either this or Jira opens the trace app's Integrations module; each connector needs its own.
  // Like Jira, the GitHub sign-in is the account's own, entered on its Integrations screen.
  { key: 'github', label: 'GitHub', source: 'trace' },
  // The Azure DevOps connector (traceability-matrix, 2026-11-09), `account_access.allow_azure_devops`.
  // OPT-IN. Like Jira and GitHub it opens the trace app's Integrations module and needs its own
  // licence; its sign-in is the account's own, entered on its Integrations screen.
  { key: 'ado', label: 'Azure DevOps', source: 'trace' },
  // BOM viewer (traceability-matrix 3.46.0), `account_access.allow_bom`. The one
  // OPT-IN module: its column defaults to 0 and an absent value reads as OFF —
  // see `moduleFlag()` in lib/trace.ts. Hidden from a customer until ticked here.
  { key: 'bom', label: 'BOM', source: 'trace' },
  // Software BOM (traceability-matrix 4.30.0), `account_access.allow_sbom`. OPT-IN. A SECOND
  // licence that also opens the trace app's BOM module; the hardware BOM still needs `bom`.
  { key: 'sbom', label: 'SBOM', source: 'trace' },
  // Ask Paul's regulatory sub-modules — master `accounts.regulatory_modules`. Hiding one
  // removes its sidebar entry and makes its routes answer 403 (enforced in Ask Paul).
  { key: 'fda_510k', label: '510(k)', source: 'master' },
  { key: 'mdsap', label: 'MDSAP', source: 'master' },
  { key: 'standards', label: 'Standards', source: 'master' },
];

/**
 * The modules grouped by type — the Accounts grid's Modules popover shows one row per
 * group. Every key in MODULES must appear in exactly one group; `groupedModules()`
 * puts any it misses in a trailing "Other" group so a new module is never hidden.
 */
export const MODULE_GROUPS: readonly { title: string; keys: readonly ModuleKey[] }[] = [
  { title: 'Platform', keys: ['ask_paul', 'multi_language', 'home'] },
  // ALM = the trace app's "Design Control / ALM" nav section (AppNav.jsx secDesign).
  { title: 'ALM', keys: ['trace', 'risk', 'defects'] },
  {
    title: 'QMS',
    keys: ['training', 'review', 'supplier_portal', 'assets', 'bom', 'sbom'],
  },
  { title: 'Integrations', keys: ['integrations', 'github', 'ado'] },
  { title: 'Regulatory (Ask Paul)', keys: ['fda_510k', 'mdsap', 'standards'] },
];

export function groupedModules(): { title: string; modules: ModuleDef[] }[] {
  const byKey = new Map(MODULES.map((m) => [m.key, m]));
  const used = new Set<ModuleKey>();
  const groups = MODULE_GROUPS.map((g) => ({
    title: g.title,
    modules: g.keys.flatMap((k) => {
      const m = byKey.get(k);
      if (!m) return [];
      used.add(k);
      return [m];
    }),
  }));
  const rest = MODULES.filter((m) => !used.has(m.key));
  if (rest.length) groups.push({ title: 'Other', modules: [...rest] });
  return groups;
}
