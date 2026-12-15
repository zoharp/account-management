'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ACCOUNT_KINDS, kindLabel, type KindFilter } from '@/lib/account-kind-key';
import type { AccountKind } from '@/lib/types';
import { useCan } from './AccessContext';

/**
 * Notices — planned downtime and other messages to the users of the traceability app
 * (Orcanos Compliance Suite). Each notice lives in ONE region's traceability database
 * (`notices.py`); creating one for "US + EU" writes one per region.
 *
 * Users see it as a banner on every page (and on the login screen when it targets every
 * account); "E-mail…" sends it once to every known user e-mail of the targeted accounts.
 */

type Kind = 'info' | 'maintenance' | 'outage';
interface Notice {
  id: string; region: string; kind: Kind; title: string; message: string;
  down_from: string; down_until: string; show_from: string; show_until: string;
  shown_from?: string; shown_until?: string; accounts: string[]; closable: boolean;
  cancelled: boolean; live?: boolean; created_by: string; created_at: string; updated_at: string;
  email_status: string; email_sent: number; email_failed: number; email_error: string;
  emailed_at: string; emailed_by: string;
}
interface MailState { configured: boolean; problems: string[] }
interface Data {
  regions: string[]; notices: Notice[]; mail: Record<string, MailState>;
  errors: Record<string, string>; accounts: Record<string, string[]>;
}
interface Draft {
  id?: string; region?: string; regions: string[]; kind: Kind; title: string; message: string;
  down_from: string; down_until: string; show_from: string; show_until: string;
  allAccounts: boolean; accounts: string[]; closable: boolean;
}
interface MailPreview {
  notice: Notice; recipients?: number; by_account?: Record<string, number>; mail?: MailState;
  already_sent?: boolean; resend: boolean; busy: boolean; err: string; done?: string;
}

const KIND_LABEL: Record<Kind, string> = { maintenance: 'Planned maintenance', outage: 'Service outage', info: 'Information' };
const KIND_COLOR: Record<Kind, { bg: string; fg: string }> = {
  maintenance: { bg: '#fff4dc', fg: '#5a3d00' },
  outage: { bg: '#fde7e7', fg: '#7a1616' },
  info: { bg: '#efeaf8', fg: '#3b2470' },
};

/** ISO UTC ⇄ the <input type="datetime-local"> value in the staff member's own time zone. */
function toLocalInput(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function fromLocalInput(v: string): string {
  return v ? new Date(v).toISOString() : '';
}
function fmt(iso?: string): string {
  if (!iso) return '';
  return new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
function range(a?: string, b?: string): string {
  if (!a && !b) return '—';
  return `${fmt(a) || '…'} → ${fmt(b) || '…'}`;
}
function stateOf(n: Notice): { label: string; tone: string } {
  if (n.cancelled) return { label: 'Cancelled', tone: 'acl-badge--muted' };
  if (n.live) return { label: 'Showing now', tone: 'acl-badge--warn' };
  if (n.shown_from && new Date(n.shown_from) > new Date()) return { label: 'Scheduled', tone: '' };
  return { label: 'Ended', tone: 'acl-badge--muted' };
}

const emptyDraft = (regions: string[]): Draft => ({
  regions: [...regions], kind: 'maintenance', title: '', message: '',
  down_from: '', down_until: '', show_from: '', show_until: '',
  allAccounts: true, accounts: [], closable: true,
});

export default function NoticesClient() {
  const canChange = useCan('change'); // 1.19.0: notices reach customers — Change and up
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState('');
  const [toast, setToast] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [mail, setMail] = useState<MailPreview | null>(null);
  const [accountSearch, setAccountSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  /** Account type per tenant (missing = customer) — set on the Accounts screen. */
  const [kinds, setKinds] = useState<Record<string, AccountKind>>({});
  useEffect(() => {
    fetch('/api/accounts/kind', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { kinds: {} }))
      .then((d: { kinds?: Record<string, AccountKind> }) => setKinds(d.kinds ?? {}))
      .catch(() => { /* unreadable → everyone reads as Customer */ });
  }, []);
  const kindOf = (t: string): AccountKind => kinds[t.toLowerCase()] ?? 'customer';

  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/notices', { cache: 'no-store' });
      const d = await r.json();
      if (!r.ok) throw new Error(d.detail || `HTTP ${r.status}`);
      setData(d as Data);
      setErr('');
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // While a send runs, re-read every 4 s so the counts move.
  const sending = useMemo(() => (data?.notices || []).some((n) => n.email_status === 'sending'), [data]);
  useEffect(() => {
    if (!sending) return;
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [sending, load]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const post = async (body: Record<string, unknown>) => {
    const r = await fetch('/api/notices', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.detail || `HTTP ${r.status}`);
    return d;
  };

  const edit = (n: Notice) => setDraft({
    id: n.id, region: n.region, regions: [n.region], kind: n.kind, title: n.title, message: n.message,
    down_from: n.down_from, down_until: n.down_until, show_from: n.show_from, show_until: n.show_until,
    allAccounts: !n.accounts.length, accounts: n.accounts, closable: n.closable,
  });

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      const notice = {
        kind: draft.kind, title: draft.title.trim(), message: draft.message.trim(),
        down_from: draft.down_from, down_until: draft.down_until,
        show_from: draft.show_from, show_until: draft.show_until,
        accounts: draft.allAccounts ? [] : draft.accounts, closable: draft.closable,
      };
      if (draft.id) {
        await post({ action: 'update', region: draft.region, id: draft.id, notice });
        setToast('Notice saved. Users see the change within 5 minutes.');
      } else {
        const d = await post({ action: 'create', regions: draft.regions, notice });
        const failed = Object.entries(d.errors || {});
        setToast(failed.length
          ? `Saved in ${d.notices.length} region(s); failed in ${failed.map(([r]) => r.toUpperCase()).join(', ')}.`
          : 'Notice saved. Users see it within 5 minutes.');
      }
      setDraft(null);
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const act = async (n: Notice, action: 'cancel' | 'delete') => {
    const q = action === 'cancel'
      ? `Stop showing "${n.title}" now?`
      : `Delete "${n.title}"? It disappears from this list too.`;
    if (!window.confirm(q)) return;
    try {
      await post({ action, region: n.region, id: n.id });
      setToast(action === 'cancel' ? 'Notice stopped.' : 'Notice deleted.');
      await load();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  };

  const openMail = async (n: Notice) => {
    const m: MailPreview = { notice: n, resend: false, busy: true, err: '' };
    setMail(m);
    try {
      const d = await post({ action: 'email', region: n.region, id: n.id, dry_run: true });
      setMail({ ...m, ...d, busy: false });
    } catch (e) {
      setMail({ ...m, busy: false, err: e instanceof Error ? e.message : String(e) });
    }
  };

  const sendMail = async () => {
    if (!mail) return;
    setMail({ ...mail, busy: true, err: '' });
    try {
      const d = await post({ action: 'email', region: mail.notice.region, id: mail.notice.id, dry_run: false, resend: mail.resend });
      setMail(null);
      setToast(`Sending to ${d.recipients} people. Progress shows in the list.`);
      await load();
    } catch (e) {
      setMail({ ...mail, busy: false, err: e instanceof Error ? e.message : String(e) });
    }
  };

  const regions = data?.regions || [];
  /** Every account of the picked regions (a chosen account no longer listed stays shown). */
  const allTenants = draft
    ? Array.from(new Set([...draft.regions.flatMap((r) => data?.accounts?.[r] || []), ...draft.accounts])).sort()
    : [];
  const q = accountSearch.trim().toLowerCase();
  const visibleTenants = allTenants.filter((t) =>
    (!q || t.includes(q)) && (kindFilter === 'all' || kindOf(t) === kindFilter));
  const toggleAccount = (t: string, on: boolean) => {
    if (!draft) return;
    setDraft({ ...draft, accounts: on ? [...draft.accounts, t] : draft.accounts.filter((x) => x !== t) });
  };
  const setMany = (list: string[], on: boolean) => {
    if (!draft) return;
    const set = new Set(draft.accounts);
    list.forEach((t) => (on ? set.add(t) : set.delete(t)));
    setDraft({ ...draft, accounts: Array.from(set).sort() });
  };
  const typed = q && !allTenants.includes(q) && /^[a-z0-9._-]+$/.test(q) ? q : '';
  const canSave = !!draft && !!draft.title.trim() && draft.regions.length > 0
    && (draft.allAccounts || draft.accounts.length > 0)
    && !(draft.down_from && draft.down_until && draft.down_until <= draft.down_from);

  return (
    <div>
      <div className="app-page-header">
        <h1>Notices</h1>
        <p className="app-page-sub">
          Tell users of the Orcanos Compliance Suite about planned downtime or an outage — a banner on every page,
          and an e-mail if you want one.
        </p>
      </div>

      <div className="acl-toolbar" style={{ gap: 12 }}>
        {canChange && (
          <button className="btn-primary" onClick={() => setDraft(emptyDraft(regions))} disabled={!regions.length}>
            + New notice
          </button>
        )}
        <button className="acl-btn-cancel" onClick={load}>↻ Refresh</button>
      </div>

      {toast && (
        <div className="acl-toast acl-toast--ok" role="status">
          {toast} <button className="acl-close" aria-label="Close" onClick={() => setToast('')}>×</button>
        </div>
      )}
      {err && (
        <p className="acl-error">
          {err} <button className="acl-close" aria-label="Close" onClick={() => setErr('')}>×</button>
        </p>
      )}
      {data && Object.entries(data.errors || {}).map(([r, m]) => (
        <p key={r} className="acl-error">{r.toUpperCase()}: {m}</p>
      ))}
      {data && Object.entries(data.mail || {}).filter(([, m]) => !m.configured).map(([r, m]) => (
        <p key={r} className="acl-notice acl-notice--warn">
          E-mail is not set up on {r.toUpperCase()} — banners work, e-mails can&apos;t be sent ({m.problems.join('; ')}).
        </p>
      ))}

      {!data && !err && <p className="acl-empty">Loading…</p>}
      {data && (
        <div className="app-card" style={{ overflowX: 'auto' }}>
          {data.notices.length === 0 ? <p className="acl-empty">No notices yet.</p> : (
            <table className="acl-table">
              <thead>
                <tr>
                  <th>Notice</th><th>Region</th><th>Downtime</th><th>Shown</th><th>Accounts</th><th>State</th><th>E-mail</th><th />
                </tr>
              </thead>
              <tbody>
                {data.notices.map((n) => {
                  const st = stateOf(n);
                  return (
                    <tr key={`${n.region}:${n.id}`}>
                      <td style={{ maxWidth: 320 }}>
                        <span className="acl-badge" style={{ background: KIND_COLOR[n.kind].bg, color: KIND_COLOR[n.kind].fg }}>
                          {KIND_LABEL[n.kind]}
                        </span>{' '}
                        <b>{n.title}</b>
                        {n.message && <div className="acl-muted" style={{ fontSize: 12, whiteSpace: 'pre-wrap' }}>{n.message.slice(0, 160)}{n.message.length > 160 ? '…' : ''}</div>}
                      </td>
                      <td><span className="acl-badge acl-badge--region">{n.region.toUpperCase()}</span></td>
                      <td style={{ whiteSpace: 'nowrap' }}>{range(n.down_from, n.down_until)}</td>
                      <td style={{ whiteSpace: 'nowrap' }} className="acl-muted">{range(n.shown_from, n.shown_until)}</td>
                      <td>{n.accounts.length ? n.accounts.join(', ') : <span className="acl-muted">All</span>}</td>
                      <td><span className={`acl-badge ${st.tone}`}>{st.label}</span></td>
                      <td style={{ fontSize: 12 }}>
                        {n.email_status === 'sending' && <>Sending… {n.email_sent + n.email_failed}</>}
                        {n.email_status && n.email_status !== 'sending' && (
                          <span title={n.email_error || ''}>
                            {n.email_sent} sent{n.email_failed ? `, ${n.email_failed} failed` : ''}
                            <div className="acl-muted">{fmt(n.emailed_at)}</div>
                          </span>
                        )}
                        {!n.email_status && <span className="acl-muted">Not sent</span>}
                      </td>
                      <td className="acl-row-actions" style={{ whiteSpace: 'nowrap' }}>
                        {canChange && (<>
                        <button className="btn-sm" onClick={() => edit(n)}>Edit</button>{' '}
                        <button className="btn-sm" onClick={() => openMail(n)} disabled={n.cancelled || n.email_status === 'sending'}>E-mail…</button>{' '}
                        {!n.cancelled && st.label !== 'Ended' && <button className="btn-sm" onClick={() => act(n, 'cancel')}>Stop</button>}{' '}
                        <button className="btn-danger-sm" onClick={() => act(n, 'delete')}>Delete</button>
                        </>)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {draft && (
        <div className="acl-overlay" onClick={() => !saving && setDraft(null)}>
          <div className="acl-modal" style={{ maxWidth: 640 }} onClick={(e) => e.stopPropagation()}>
            <div className="acl-header">
              <h2>{draft.id ? 'Edit notice' : 'New notice'}</h2>
              <button className="acl-close" aria-label="Close" onClick={() => setDraft(null)}>×</button>
            </div>
            <div className="acl-detail-body" style={{ display: 'grid', gap: 12 }}>
              {!draft.id && (
                <div>
                  <span className="acl-label">Regions</span>
                  <div style={{ display: 'flex', gap: 16 }}>
                    {regions.map((r) => (
                      <label key={r} className="acl-check">
                        <input type="checkbox" checked={draft.regions.includes(r)}
                          onChange={(e) => setDraft({ ...draft, regions: e.target.checked ? [...draft.regions, r] : draft.regions.filter((x) => x !== r) })} />
                        {' '}{r.toUpperCase()}
                      </label>
                    ))}
                  </div>
                </div>
              )}
              <label>
                <span className="acl-label">Type</span>
                <select className="acl-select" value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as Kind })}>
                  {(Object.keys(KIND_LABEL) as Kind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
                </select>
              </label>
              <label>
                <span className="acl-label">Title</span>
                <input className="acl-input" maxLength={160} value={draft.title} placeholder="e.g. Upgrade to version 6.2"
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
              </label>
              <label>
                <span className="acl-label">Message</span>
                <textarea className="acl-textarea" rows={4} maxLength={4000} value={draft.message}
                  placeholder="What happens, what users should do, who to contact."
                  onChange={(e) => setDraft({ ...draft, message: e.target.value })} />
              </label>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <label style={{ flex: 1 }}>
                  <span className="acl-label">Downtime from</span>
                  <input className="acl-input" type="datetime-local" value={toLocalInput(draft.down_from)}
                    onChange={(e) => setDraft({ ...draft, down_from: fromLocalInput(e.target.value) })} />
                </label>
                <label style={{ flex: 1 }}>
                  <span className="acl-label">Downtime until</span>
                  <input className="acl-input" type="datetime-local" value={toLocalInput(draft.down_until)}
                    onChange={(e) => setDraft({ ...draft, down_until: fromLocalInput(e.target.value) })} />
                </label>
              </div>
              <p className="acl-hint">Times are in your time zone; each user sees them in theirs.</p>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <label style={{ flex: 1 }}>
                  <span className="acl-label">Show the banner from</span>
                  <input className="acl-input" type="datetime-local" value={toLocalInput(draft.show_from)}
                    onChange={(e) => setDraft({ ...draft, show_from: fromLocalInput(e.target.value) })} />
                </label>
                <label style={{ flex: 1 }}>
                  <span className="acl-label">Show the banner until</span>
                  <input className="acl-input" type="datetime-local" value={toLocalInput(draft.show_until)}
                    onChange={(e) => setDraft({ ...draft, show_until: fromLocalInput(e.target.value) })} />
                </label>
              </div>
              <p className="acl-hint">Empty = from now until the downtime ends (no downtime: 7 days).</p>
              <div>
                <span className="acl-label">Who sees it</span>
                <label className="acl-check" style={{ marginRight: 16 }}>
                  <input type="radio" checked={draft.allAccounts} onChange={() => setDraft({ ...draft, allAccounts: true })} /> Every account (also on the sign-in page)
                </label>
                <label className="acl-check">
                  <input type="radio" checked={!draft.allAccounts} onChange={() => setDraft({ ...draft, allAccounts: false })} /> Only these accounts
                </label>
                {!draft.allAccounts && (
                  <div style={{ marginTop: 8, border: '1px solid #e4e0ec', borderRadius: 8, padding: 10 }}>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
                      <input className="acl-input" style={{ flex: 1, minWidth: 160 }} value={accountSearch}
                        placeholder="Search accounts" onChange={(e) => setAccountSearch(e.target.value)} />
                      <select className="acl-select" value={kindFilter} aria-label="Account type"
                        onChange={(e) => setKindFilter(e.target.value as KindFilter)}>
                        <option value="all">All types</option>
                        {ACCOUNT_KINDS.map((k) => <option key={k.key} value={k.key}>{k.plural}</option>)}
                      </select>
                      <button type="button" className="btn-sm" onClick={() => setMany(visibleTenants, true)}
                        disabled={!visibleTenants.length}>Select all {visibleTenants.length}</button>
                      <button type="button" className="btn-sm" onClick={() => setMany(visibleTenants, false)}
                        disabled={!visibleTenants.some((t) => draft.accounts.includes(t))}>Clear</button>
                    </div>
                    <div style={{ maxHeight: 220, overflowY: 'auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: '2px 12px' }}>
                      {visibleTenants.map((t) => (
                        <label key={t} className="acl-check" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          <input type="checkbox" checked={draft.accounts.includes(t)}
                            onChange={(e) => toggleAccount(t, e.target.checked)} />
                          {' '}{t}{kindOf(t) !== 'customer' && <span className="acl-muted" style={{ fontSize: 11 }}> · {kindLabel(kindOf(t))}</span>}
                        </label>
                      ))}
                      {!visibleTenants.length && <span className="acl-muted">No account matches.</span>}
                    </div>
                    {typed && (
                      <button type="button" className="btn-sm" style={{ marginTop: 6 }}
                        onClick={() => { setMany([typed], true); setAccountSearch(''); }}>
                        + Add &quot;{typed}&quot; (not in the list)
                      </button>
                    )}
                    <p className="acl-hint" style={{ marginTop: 6 }}>
                      <b>{draft.accounts.length}</b> selected{draft.accounts.length ? `: ${draft.accounts.slice(0, 8).join(', ')}${draft.accounts.length > 8 ? ` +${draft.accounts.length - 8} more` : ''}` : ''}
                    </p>
                  </div>
                )}
              </div>
              <label className="acl-check">
                <input type="checkbox" checked={draft.closable} onChange={(e) => setDraft({ ...draft, closable: e.target.checked })} />
                {' '}Users may close the banner (it comes back if you change the notice)
              </label>

              <div>
                <span className="acl-label">Preview</span>
                <div style={{
                  background: KIND_COLOR[draft.kind].bg, color: KIND_COLOR[draft.kind].fg, borderRadius: 8,
                  padding: '8px 14px', fontSize: 13, lineHeight: 1.45,
                }}>
                  <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', opacity: 0.8 }}>{KIND_LABEL[draft.kind]}</span>{' '}
                  <b>{draft.title || 'Title'}</b>{' '}
                  {(draft.down_from || draft.down_until) && <b>{range(draft.down_from, draft.down_until)}</b>}
                  {draft.message && <div style={{ whiteSpace: 'pre-wrap' }}>{draft.message}</div>}
                </div>
              </div>
            </div>
            <div className="acl-actions">
              <button className="acl-btn-cancel" onClick={() => setDraft(null)} disabled={saving}>Cancel</button>
              <button className="btn-primary" onClick={save} disabled={!canSave || saving}>
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      {mail && (
        <div className="acl-overlay" onClick={() => !mail.busy && setMail(null)}>
          <div className="acl-modal" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
            <div className="acl-header">
              <h2>E-mail this notice</h2>
              <button className="acl-close" aria-label="Close" onClick={() => setMail(null)}>×</button>
            </div>
            <div className="acl-detail-body">
              <p><b>{mail.notice.title}</b> <span className="acl-badge acl-badge--region">{mail.notice.region.toUpperCase()}</span></p>
              {mail.busy && mail.recipients === undefined && <p className="acl-empty">Counting recipients…</p>}
              {mail.recipients !== undefined && (
                <>
                  <p>
                    Goes to <b>{mail.recipients}</b> {mail.recipients === 1 ? 'person' : 'people'} — every user e-mail
                    this region knows for {mail.notice.accounts.length ? 'these accounts' : 'every account'}
                    {' '}(one e-mail each, from no-reply).
                  </p>
                  {mail.by_account && Object.keys(mail.by_account).length > 0 && (
                    <table className="acl-table" style={{ marginBottom: 12 }}>
                      <tbody>
                        {Object.entries(mail.by_account).sort(([a], [b]) => a.localeCompare(b)).map(([a, c]) => (
                          <tr key={a}><td>{a}</td><td className="acl-num">{c}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  <p className="acl-hint">Users whose account never sent an e-mail address at sign-in are not reached — the banner still shows to them.</p>
                  {mail.mail && !mail.mail.configured && (
                    <p className="acl-notice acl-notice--warn">E-mail is not set up on this region: {mail.mail.problems.join('; ')}</p>
                  )}
                  {mail.already_sent && (
                    <label className="acl-check">
                      <input type="checkbox" checked={mail.resend} onChange={(e) => setMail({ ...mail, resend: e.target.checked })} />
                      {' '}Already sent on {fmt(mail.notice.emailed_at)} — send again
                    </label>
                  )}
                </>
              )}
              {mail.err && <p className="acl-error">{mail.err}</p>}
            </div>
            <div className="acl-actions">
              <button className="acl-btn-cancel" onClick={() => setMail(null)} disabled={mail.busy}>Cancel</button>
              <button className="btn-primary" onClick={sendMail}
                disabled={mail.busy || !mail.recipients || (mail.mail && !mail.mail.configured) || (mail.already_sent && !mail.resend)}>
                {mail.busy && mail.recipients !== undefined ? 'Sending…' : `Send to ${mail.recipients ?? 0}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
