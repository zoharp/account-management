'use client';

import { useEffect, useRef, useState } from 'react';
import TestResult from './TestResult';
import { normalizeOrcanosUrl, traceTenantForAccount } from '@/lib/orcanos-url';
import { DATA_REGIONS, DEFAULT_REGION, REGION_LABELS } from '@/lib/regions';
import type {
  AccountListRow,
  ConnectionTestResult,
  DataRegion,
  ProvisionState,
} from '@/lib/types';

/**
 * Port of CreateAccountModal.jsx.
 *
 * The form and the progress log are unchanged. What changed is the transport:
 * QMS reads one long NDJSON stream, this polls a resumable job (see
 * lib/provisioning.ts for why). The rendered log lines are identical, so the
 * user-visible behaviour is the same.
 *
 * Closing the modal mid-provision does NOT cancel the job — it keeps running
 * server-side and the account appears on the next refresh. The dialog says so,
 * because in the streaming version closing it really did abandon the work.
 */

const POLL_MS = 4000;

interface LogLine {
  type: 'info' | 'complete' | 'error';
  text: string;
}

interface JobView {
  id: string;
  state: ProvisionState;
  project_ref: string | null;
  project_status: string | null;
  message: string | null;
  account_id: string | null;
}

export default function CreateAccountModal({
  existingNames,
  canProvision = true,
  onCreated,
  onClose,
}: {
  /** 1.15.0 — Create without Ask Paul access cannot create a database (the route refuses it too). */
  canProvision?: boolean;
  /**
   * Every name already taken — master account names AND traceability tenants,
   * since a new account whose name collides with a tenant would merge into that
   * row on the next load. The server answers 409 on a duplicate regardless (it
   * is the only check that cannot race); this is so the operator finds out while
   * typing rather than after filling the whole form in.
   */
  existingNames: string[];
  onCreated: (account: AccountListRow) => void;
  onClose: () => void;
}) {
  const [accountName, setAccountName] = useState('');
  /**
   * Data residency, and the one field on this form that cannot be corrected
   * later — see `lib/regions.ts`. Defaults to US because that is where every
   * existing account is; EU is a deliberate choice made for a customer who
   * contracts for it.
   */
  const [region, setRegion] = useState<DataRegion>(DEFAULT_REGION);

  const [orcanosHost, setOrcanosHost] = useState('');
  const [orcanosDb, setOrcanosDb] = useState('');
  const [orcanosUser, setOrcanosUser] = useState('');
  const [orcanosPassword, setOrcanosPassword] = useState('');
  const [orcanosApiUrl, setOrcanosApiUrl] = useState('');
  const [apiUsername, setApiUsername] = useState('');
  const [apiPassword, setApiPassword] = useState('');
  const [showApiPw, setShowApiPw] = useState(false);
  const [testingApi, setTestingApi] = useState(false);
  const [apiResult, setApiResult] = useState<ConnectionTestResult | null>(null);

  // Which modules the new tenant is licensed for. These are written to the
  // traceability instance's `account_access` row, which is where all three
  // licences live — see lib/module-catalog.ts.
  const [modTrace, setModTrace] = useState(true);
  const [modTraining, setModTraining] = useState(false);
  // Opt-in like everywhere else — never pre-ticked.
  const [modBom, setModBom] = useState(false);
  const [modReview, setModReview] = useState(false);
  const [modRisk, setModRisk] = useState(false);
  const [modAskPaul, setModAskPaul] = useState(false);

  // Off by default. Only Ask Paul needs a per-tenant database, and provisioning
  // one is the slowest and most failure-prone step in this form; an account
  // that is only licensed for Traceability or Training needs nothing from it.
  const [provisionDb, setProvisionDb] = useState(false);

  const [creating, setCreating] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [lines, setLines] = useState<LogLine[]>([]);
  const [jobId, setJobId] = useState<string | null>(null);
  // A failed job whose Supabase project exists but whose account was never written.
  const [canRetry, setCanRetry] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const lastKeyRef = useRef<string>('');

  // Case-insensitively, because the server's duplicate check is `ilike` and
  // because two accounts differing only in case would be indistinguishable in
  // the list.
  const trimmedName = accountName.trim();
  const duplicateName =
    trimmedName.length > 0 &&
    existingNames.some((n) => n.trim().toLowerCase() === trimmedName.toLowerCase());

  // The same answer the create route will compute — `traceTenantForAccount` is
  // client-safe precisely so the form can show it before the account exists.
  const licenceTenant = traceTenantForAccount({
    orcanosApiUrl: orcanosApiUrl.trim() || null,
    accountName: trimmedName,
  });

  // Ask Paul is the only module with a per-tenant database, and licensing it
  // without one produces a hand-off into an app that has nothing to read. The
  // tick is therefore tied to the database box rather than merely warned about,
  // and unticking the database takes the licence with it.
  useEffect(() => {
    if (!provisionDb && modAskPaul) setModAskPaul(false);
  }, [provisionDb, modAskPaul]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [lines]);

  function addLine(type: LogLine['type'], text: string) {
    setLines((prev) => [...prev, { type, text }]);
  }

  /**
   * Turn a polled job state into log lines, suppressing repeats — the poll
   * fires every few seconds but the state only changes every minute or so.
   */
  function renderJob(job: JobView) {
    const key = `${job.state}:${job.project_status ?? ''}`;
    if (key === lastKeyRef.current) return;
    lastKeyRef.current = key;

    switch (job.state) {
      case 'creating_project':
        addLine('info', job.message || 'Creating Supabase project…');
        break;
      case 'waiting_healthy':
        addLine(
          'info',
          `Waiting for database to come online (${job.project_status || 'starting'})`,
        );
        break;
      case 'fetching_keys':
        addLine('info', 'Fetching API keys');
        break;
      case 'running_schema':
        addLine('info', 'Setting up schema');
        break;
      case 'saving_account':
        addLine('complete', 'Database ready');
        break;
      case 'done':
        addLine('complete', 'Account created');
        break;
      case 'error':
        addLine('error', job.message || 'Failed');
        setCanRetry(Boolean(job.project_ref) && !job.account_id);
        break;
    }
  }

  async function testApi() {
    setTestingApi(true);
    setApiResult(null);
    try {
      const res = await fetch('/api/orcanos/test-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_url: normalizeOrcanosUrl(orcanosApiUrl),
          username: apiUsername,
          password: apiPassword || undefined,
        }),
      });
      setApiResult((await res.json()) as ConnectionTestResult);
    } catch (e) {
      setApiResult({ success: false, error: e instanceof Error ? e.message : String(e) });
    }
    setTestingApi(false);
  }

  async function create() {
    if (!accountName.trim()) {
      setError('Account name is required.');
      return;
    }
    if (duplicateName) {
      setError(`An account named '${accountName.trim()}' already exists.`);
      return;
    }
    setCreating(true);
    setError('');
    setLines([]);
    setDone(false);
    setCanRetry(false);
    lastKeyRef.current = '';

    try {
      const body: Record<string, string> = {
        account_name: accountName.trim(),
        orcanos_db_host: orcanosHost.trim(),
        orcanos_db_name: orcanosDb.trim(),
        orcanos_db_user: orcanosUser.trim(),
        orcanos_api_url: orcanosApiUrl.trim(),
        orcanos_username: apiUsername.trim(),
      };
      if (orcanosPassword) body.orcanos_db_password = orcanosPassword;
      if (apiPassword) body.orcanos_api_password = apiPassword;

      const res = await fetch('/api/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...body,
          region,
          provision: provisionDb,
          modules: { trace: modTrace, training: modTraining, review: modReview, risk: modRisk, bom: modBom, ask_paul: modAskPaul },
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        job?: JobView;
        account?: AccountListRow;
        detail?: string;
      };

      // No database asked for: the account already exists when this returns,
      // there is no job to drive. A 502 means master was written but the module
      // licences were not — `detail` names which half landed, and the account
      // must still be added to the list.
      if (!provisionDb) {
        if (data.account) onCreated(data.account);
        if (!res.ok) {
          setError(data.detail || `Server error (${res.status})`);
          setCreating(false);
          return;
        }
        setLines([{ type: 'complete', text: `Account '${accountName.trim()}' created` }]);
        setDone(true);
        setCreating(false);
        return;
      }

      if (!res.ok || !data.job) {
        setError(data.detail || `Server error (${res.status})`);
        setCreating(false);
        return;
      }

      setJobId(data.job.id);
      renderJob(data.job);
      if (data.job.state === 'error') {
        setError(data.job.message || 'Account creation failed');
        setCreating(false);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create account');
      setCreating(false);
    }
  }

  /**
   * Resume a failed job from the step it died on. Pressing Create again would
   * try to make a second Supabase project with the same name — refused by
   * Supabase, and the first one stays billed with no account behind it.
   */
  async function retry() {
    if (!jobId) return;
    setError('');
    setCanRetry(false);
    lastKeyRef.current = '';
    try {
      const res = await fetch(`/api/accounts/provision/${jobId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ retry: true }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        job?: JobView;
        account?: AccountListRow | null;
        detail?: string;
      };
      if (!res.ok || !data.job) {
        setError(data.detail || `Server error (${res.status})`);
        return;
      }
      renderJob(data.job);
      if (data.job.state === 'done') {
        setDone(true);
        if (data.account) onCreated(data.account);
      } else if (data.job.state === 'error') {
        setError(data.job.message || 'Account creation failed');
      } else {
        setCreating(true);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Retry failed');
    }
  }

  // Drive the job forward. Each POST advances it by one step and returns the
  // new state; a failed poll is retried on the next interval rather than
  // failing the job, since the work continues server-side regardless.
  useEffect(() => {
    if (!jobId || !creating) return;

    let cancelled = false;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/accounts/provision/${jobId}`, { method: 'POST' });
        if (!res.ok) return;
        const data = (await res.json()) as { job: JobView; account: AccountListRow | null };
        if (cancelled) return;

        renderJob(data.job);

        if (data.job.state === 'done') {
          setDone(true);
          setCreating(false);
          if (data.account) onCreated(data.account);
        } else if (data.job.state === 'error') {
          setError(data.job.message || 'Account creation failed');
          setCreating(false);
        }
      } catch {
        // Transient — the next tick retries.
      }
    }, POLL_MS);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [jobId, creating, onCreated]);

  const linePrefix: Record<LogLine['type'], string> = {
    info: '  ',
    complete: '  ✓',
    error: '  ✗',
  };

  return (
    <div className="acl-overlay" onClick={creating ? undefined : onClose}>
      <div className="acl-modal" onClick={(e) => e.stopPropagation()}>
        <div className="acl-header">
          <h2>Create New Account</h2>
          <button className="acl-close" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="acl-detail-body">
          <div className="acl-section">
            <div className="acl-field-row">
              <label className="acl-label">Account Name *</label>
              <input
                className="acl-input"
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                placeholder="e.g. medtech-corp"
                disabled={creating || done}
                aria-invalid={duplicateName || undefined}
              />
            </div>
            {duplicateName && (
              <p className="acl-hint acl-hint--warn">
                <strong>{accountName.trim()}</strong> is already taken — account names are unique,
                and a name is matched without regard to case. Pick another one, or edit the existing
                account instead.
              </p>
            )}
          </div>

          {/*
            Data residency. Deliberately the second thing on the form, above
            Modules: it decides where the account's database is created, so it
            cannot be an afterthought further down — and unlike every other field
            here it cannot be corrected afterwards.
          */}
          <div className="acl-section">
            <h3 className="acl-section-title">Data Region</h3>
            <div className="acl-field-row">
              <label className="acl-label" htmlFor="acl-region">
                Where this account&apos;s data lives *
              </label>
              <select
                id="acl-region"
                className="acl-input"
                value={region}
                onChange={(e) => setRegion(e.target.value as DataRegion)}
                disabled={creating || done}
              >
                {DATA_REGIONS.map((r) => (
                  <option key={r} value={r}>
                    {REGION_LABELS[r].label}
                  </option>
                ))}
              </select>
            </div>
            <p className="acl-hint">{REGION_LABELS[region].hint}</p>
            <p className="acl-hint acl-hint--warn">
              <strong>This cannot be changed later.</strong> It decides which region the
              account&apos;s own database is created in and which traceability instance holds its
              data — neither of which can be moved afterwards. Getting it wrong means creating the
              account again in the right region.
            </p>
          </div>

          <div className="acl-section">
            <h3 className="acl-section-title">Modules</h3>
            <label className="acl-check">
              <input
                type="checkbox"
                checked={modTrace}
                onChange={(e) => setModTrace(e.target.checked)}
                disabled={creating || done}
              />
              <span>
                <strong>Traceability</strong> — requirement-to-test matrices, coverage funnel,
                trace graph.
              </span>
            </label>
            <label className="acl-check">
              <input
                type="checkbox"
                checked={modTraining}
                onChange={(e) => setModTraining(e.target.checked)}
                disabled={creating || done}
              />
              <span>
                <strong>Training</strong> — who owes training on which document revision.
              </span>
            </label>
            <label className="acl-check">
              <input
                type="checkbox"
                checked={modReview}
                onChange={(e) => setModReview(e.target.checked)}
                disabled={creating || done}
              />
              <span>
                <strong>Doc Review</strong> — review DMS drafts with the team before routing for
                signature. <em>Needs traceability 4.8.0.</em>
              </span>
            </label>
            <label className="acl-check">
              <input
                type="checkbox"
                checked={modRisk}
                onChange={(e) => setModRisk(e.target.checked)}
                disabled={creating || done}
              />
              <span>
                <strong>Risk Management</strong> — FMEA risk analysis linked to requirements and
                tests. <em>Needs traceability 4.12.0.</em>
              </span>
            </label>
            <label className="acl-check">
              <input
                type="checkbox"
                checked={modBom}
                onChange={(e) => setModBom(e.target.checked)}
                disabled={creating || done}
              />
              <span>
                <strong>BOM</strong> — Bill-of-Materials viewer: trees, where-used, costs.{' '}
                <em>Needs traceability 3.46.0.</em>
              </span>
            </label>
            <label
              className="acl-check"
              title={
                provisionDb
                  ? undefined
                  : 'Ask Paul needs a database. Tick “Provision a dedicated Supabase database” below.'
              }
            >
              <input
                type="checkbox"
                checked={modAskPaul}
                onChange={(e) => setModAskPaul(e.target.checked)}
                disabled={creating || done || !provisionDb}
              />
              <span>
                <strong>Ask Paul</strong> — the RAG compliance assistant.{' '}
                <em>Needs a database.</em>
              </span>
            </label>
            {!provisionDb && (
              <p className="acl-hint">
                Ask Paul cannot be licensed until this account has a database — tick{' '}
                <em>Provision a dedicated Supabase database</em> below, or license it later from the
                account&rsquo;s pills once one exists.
              </p>
            )}
            <p className="acl-hint">
              Licences are stored on the traceability instance. Traceability and Training need
              nothing else — they are usable as soon as the account exists.
            </p>
            {/* The allowlist row is keyed on the Orcanos tenant, and with no
                Orcanos API URL the account name is all there is to key it on.
                That guess is right for every account since the 2026-08-29
                rename and wrong for anyone whose label differs from their
                virtual dir — so it is shown, not assumed. */}
            {licenceTenant.tenant && (
              <p
                className={`acl-hint${licenceTenant.from === 'account_name' ? ' acl-hint--warn' : ''}`}
              >
                Written to traceability tenant <strong>{licenceTenant.tenant}</strong>
                {licenceTenant.from === 'url' ? (
                  <> — taken from the Orcanos API URL below.</>
                ) : (
                  <>
                    {' '}
                    — guessed from the account name, because no Orcanos API URL is set. If this
                    customer&rsquo;s Orcanos URL says something else, set it below: a licence keyed
                    on the wrong tenant reaches nobody.
                  </>
                )}
              </p>
            )}
          </div>

          <div className="acl-section">
            <h3 className="acl-section-title">
              Database <span>only Ask Paul needs one</span>
            </h3>
            <label className="acl-check">
              <input
                type="checkbox"
                checked={provisionDb}
                onChange={(e) => setProvisionDb(e.target.checked)}
                disabled={creating || done || !canProvision}
              />
              <span>
                Provision a dedicated Supabase database now — takes 1–2 minutes.
              </span>
            </label>
            {!canProvision && (
              <p className="acl-hint">
                Your access does not include creating Ask Paul databases. Create the account
                without one; an Admin or someone with Ask Paul access can add it later from the
                account&rsquo;s <em>Ask Paul</em> tab.
              </p>
            )}
            {provisionDb && (
              <p className="acl-hint">
                ⚠️ Provisioning creates a <strong>real, billable</strong> Supabase project before
                the account row exists. If a later step fails the project is left behind and has to
                be removed by hand.
              </p>
            )}
          </div>

          <div className="acl-section">
            <h3 className="acl-section-title">
              Orcanos DB — SQL Server <span>optional</span>
            </h3>
            <div className="acl-field-row">
              <label className="acl-label">Host</label>
              <input
                className="acl-input"
                value={orcanosHost}
                onChange={(e) => setOrcanosHost(e.target.value)}
                placeholder="server.database.windows.net"
                disabled={creating}
              />
            </div>
            <div className="acl-field-row">
              <label className="acl-label">Database</label>
              <input
                className="acl-input"
                value={orcanosDb}
                onChange={(e) => setOrcanosDb(e.target.value)}
                placeholder="OrcanosQMS"
                disabled={creating}
              />
            </div>
            <div className="acl-field-row">
              <label className="acl-label">User</label>
              <input
                className="acl-input"
                value={orcanosUser}
                onChange={(e) => setOrcanosUser(e.target.value)}
                placeholder="sa"
                disabled={creating}
              />
            </div>
            <div className="acl-field-row">
              <label className="acl-label">Password</label>
              <input
                className="acl-input"
                type="password"
                value={orcanosPassword}
                onChange={(e) => setOrcanosPassword(e.target.value)}
                placeholder="Optional"
                disabled={creating}
              />
            </div>
            <div className="acl-field-row">
              <label className="acl-label">REST API URL</label>
              <input
                className="acl-input"
                value={orcanosApiUrl}
                onChange={(e) => setOrcanosApiUrl(e.target.value)}
                onBlur={() => setOrcanosApiUrl(normalizeOrcanosUrl(orcanosApiUrl))}
                placeholder="app.orcanos.com/orcanos"
                disabled={creating}
              />
            </div>

            <div className="acl-subgroup">
              <div className="acl-subgroup-title">API Credentials</div>
              <div className="acl-field-row">
                <label className="acl-label">Username</label>
                <input
                  className="acl-input"
                  value={apiUsername}
                  onChange={(e) => setApiUsername(e.target.value)}
                  placeholder="your.name@company.com"
                  disabled={creating}
                />
              </div>
              <div className="acl-field-row">
                <label className="acl-label">Password</label>
                <div className="acl-pw-wrap">
                  <input
                    className="acl-input"
                    type={showApiPw ? 'text' : 'password'}
                    value={apiPassword}
                    onChange={(e) => setApiPassword(e.target.value)}
                    placeholder="Optional"
                    disabled={creating}
                  />
                  <button
                    type="button"
                    className="acl-pw-toggle"
                    onClick={() => setShowApiPw((v) => !v)}
                    disabled={creating}
                    aria-label={showApiPw ? 'Hide password' : 'Show password'}
                  >
                    {showApiPw ? '🙈' : '👁'}
                  </button>
                </div>
              </div>
              <div className="acl-inline-actions">
                <button
                  type="button"
                  className="acl-btn-cancel"
                  onClick={() => void testApi()}
                  disabled={testingApi || creating || !orcanosApiUrl.trim() || !apiUsername.trim()}
                >
                  {testingApi ? 'Testing…' : 'Test API'}
                </button>
                <TestResult result={apiResult} />
              </div>
            </div>
          </div>

          {(creating || lines.length > 0) && (
            <div className="acl-log">
              {lines.length === 0 && <div className="acl-log-info">Starting…</div>}
              {lines.map((ln, i) => (
                <div key={i} className={`acl-log-${ln.type}`}>
                  {linePrefix[ln.type]} {ln.text}
                </div>
              ))}
              <div ref={bottomRef} />
            </div>
          )}

          {creating && (
            <div className="acl-warning" style={{ marginTop: 10 }}>
              Provisioning continues on the server. You can close this dialog — the account will
              appear in the list once it finishes.
            </div>
          )}

          {error && <div className="acl-error">{error}</div>}

          <div className="acl-actions">
            <button className="acl-btn-cancel" onClick={onClose}>
              {creating ? 'Close' : 'Cancel'}
            </button>
            {/* A failed job whose project already exists resumes; it never re-creates. */}
            {jobId && canRetry && !creating && !done ? (
              <button className="btn-primary" onClick={() => void retry()}>
                Retry
              </button>
            ) : (
              <button
                className="btn-primary"
                onClick={() => void create()}
                disabled={creating || done || duplicateName || !trimmedName}
              >
                {creating ? 'Creating…' : 'Create'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
