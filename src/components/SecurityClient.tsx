'use client';

import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { kindLabel } from '@/lib/account-kind-key';
import type { AccountKind } from '@/lib/types';

/**
 * Security — every control the traceability app enforces (rate limits, sign-in throttles,
 * lockouts, upload caps, quotas, alerts) with the number in force, and which accounts and client
 * addresses came near (≥ 70 %) or hit a limit. Read from traceability-matrix
 * `GET /api/admin/security/controls` through GET /api/security (staff only).
 * Counters are in that server's memory: a restart starts them again; each machine counts its own.
 */

type Level = 'ok' | 'near' | 'hit';
interface Control {
  group: string; id: string; name: string; limit: number | null; unit: string; window: string;
  scope: string; action: string; setting: string; protects: string; on: boolean; per_account: boolean;
}
interface Item { control: string; used: number; limit: number; pct: number; level: Level; detail: string; window: string }
interface Account { account: string; level: Level; worst_pct: number; items: Item[] }
interface Gauge { id: string; name: string; used: number; limit: number; pct: number; level: Level; detail: string }
interface Address { address: string; limit_kind: string; rate: number; peak_pct: number; calls: number; refused: number; level: Level }
interface Data {
  region: string; regions: string[]; generated_at: string; server_name: string; near: number;
  controls: Control[]; server: Gauge[]; accounts: Account[]; addresses: Address[]; problems: string[]; note: string;
}

const REFRESH_S = 30;
const TONE: Record<Level, { bg: string; fg: string; bd: string; bar: string; label: string }> = {
  ok: { bg: 'var(--ok-bg)', fg: 'var(--ok-fg)', bd: 'var(--ok-border)', bar: '#86efac', label: 'OK' },
  near: { bg: 'var(--warn-bg)', fg: 'var(--warn-fg)', bd: 'var(--warn-border)', bar: '#f5a623', label: 'Near limit' },
  hit: { bg: 'var(--err-bg)', fg: 'var(--err-fg)', bd: 'var(--err-border)', bar: '#e5484d', label: 'At limit' },
};
const RANK: Record<Level, number> = { hit: 2, near: 1, ok: 0 };

export default function SecurityClient() {
  const [region, setRegion] = useState('');
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);
  const [auto, setAuto] = useState(true);
  const [open, setOpen] = useState<string>('');
  const [showOk, setShowOk] = useState(false);
  const [q, setQ] = useState('');
  const [kinds, setKinds] = useState<Record<string, AccountKind>>({});

  useEffect(() => {
    fetch('/api/accounts/kind', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { kinds: {} }))
      .then((d: { kinds?: Record<string, AccountKind> }) => setKinds(d.kinds ?? {}))
      .catch(() => {});
  }, []);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const res = await fetch(`/api/security${region ? `?region=${region}` : ''}`, { cache: 'no-store' });
      const d = await res.json();
      if (d.region && d.region !== region) setRegion(d.region);
      if (!res.ok) throw new Error(res.status === 501
        ? 'This region runs a traceability version without the security dashboard yet — deploy traceability-matrix first.'
        : d.detail || `HTTP ${res.status}`);
      setData(d as Data);
      setErr('');
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
    setLoading(false);
  }, [region]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!auto) return;
    const t = setInterval(() => { if (!document.hidden) load(true); }, REFRESH_S * 1000);
    return () => clearInterval(t);
  }, [auto, load]);

  const names = useMemo(() => Object.fromEntries((data?.controls ?? []).map((c) => [c.id, c])), [data]);
  const accounts = data?.accounts ?? [];
  const hit = accounts.filter((a) => a.level === 'hit');
  const near = accounts.filter((a) => a.level === 'near');
  const watched = accounts.filter((a) => a.level !== 'ok');
  const calm = accounts.filter((a) => a.level === 'ok');
  const addrHot = (data?.addresses ?? []).filter((a) => a.level !== 'ok');
  const serverWorst: Level = (data?.server ?? []).reduce<Level>((w, g) => (RANK[g.level] > RANK[w] ? g.level : w), 'ok');
  const alertMail = (data?.controls ?? []).find((c) => c.id === 'alert_mail');

  const groups = useMemo(() => {
    const s = q.trim().toLowerCase();
    const list = (data?.controls ?? []).filter((c) => !s ||
      [c.name, c.group, c.setting, c.scope, c.protects, c.action].join(' ').toLowerCase().includes(s));
    const g: Record<string, Control[]> = {};
    for (const c of list) (g[c.group] ??= []).push(c);
    return Object.entries(g);
  }, [data, q]);

  return (
    <div>
      <div className="app-page-head">
        <div>
          <h1>Security</h1>
          <p className="app-page-sub">
            Every protection the Traceability app enforces, with the number in force now, and the accounts and
            addresses that came near a limit. Near = {Math.round((data?.near ?? 0.7) * 100)} % or more.
          </p>
        </div>
      </div>

      <div className="acl-toolbar" style={{ gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        {(data?.regions?.length ?? 0) > 1 && (
          <select className="acl-select" value={region} onChange={(e) => setRegion(e.target.value)} aria-label="Region">
            {data!.regions.map((r) => <option key={r} value={r}>{r.toUpperCase()}</option>)}
          </select>
        )}
        <button className="acl-btn-cancel" onClick={() => load()} disabled={loading}>↻ Refresh</button>
        <label className="acl-muted" style={{ fontSize: 13, display: 'inline-flex', gap: 6, alignItems: 'center' }}>
          <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
          Refresh every {REFRESH_S} s
        </label>
        {data && (
          <span className="acl-muted" style={{ fontSize: 12 }} title={data.note}>
            {data.server_name} · read {new Date(data.generated_at).toLocaleTimeString()} ⓘ
          </span>
        )}
      </div>

      {err && <p className="acl-error">{err}</p>}
      {loading && !data && <p className="acl-empty">Loading…</p>}
      {data && data.problems?.length > 0 && (
        <p className="acl-error">Some parts could not be read: {data.problems.join(' · ')}</p>
      )}

      {data && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, marginBottom: 16 }}>
            <Tile label="Accounts at a limit" value={hit.length} level={hit.length ? 'hit' : 'ok'} />
            <Tile label="Accounts near a limit" value={near.length} level={near.length ? 'near' : 'ok'} />
            <Tile label="Addresses near / at a limit" value={addrHot.length} level={addrHot.some((a) => a.level === 'hit') ? 'hit' : addrHot.length ? 'near' : 'ok'} />
            <Tile label="Server" value={TONE[serverWorst].label} level={serverWorst} />
            <Tile label="Controls in force" value={data.controls.filter((c) => c.on).length}
              sub={`${data.controls.filter((c) => !c.on).length} switched off`} level={data.controls.some((c) => !c.on) ? 'near' : 'ok'} />
            <Tile label="Alert e-mails" value={alertMail?.on ? 'On' : 'Off'} sub={alertMail?.on ? `${alertMail.limit} recipient(s)` : 'ALERT_EMAIL not set'}
              level={alertMail?.on ? 'ok' : 'near'} />
          </div>

          <div className="app-card" style={{ padding: 16, marginBottom: 16 }}>
            <h2 className="acl-section-title">Accounts near a limit</h2>
            {watched.length === 0 ? (
              <p className="acl-empty">No account is near a limit. {calm.length ? `${calm.length} account(s) watched, all below ${Math.round(data.near * 100)} %.` : ''}</p>
            ) : (
              <AccountTable rows={watched} names={names} kinds={kinds} open={open} setOpen={setOpen} />
            )}
            {calm.length > 0 && (
              <div style={{ marginTop: 10 }}>
                <button className="acl-btn-cancel" onClick={() => setShowOk((v) => !v)}>
                  {showOk ? 'Hide' : 'Show'} the {calm.length} account(s) below the line
                </button>
                {showOk && <div style={{ marginTop: 10 }}><AccountTable rows={calm} names={names} kinds={kinds} open={open} setOpen={setOpen} /></div>}
              </div>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: 16, marginBottom: 16 }}>
            <div className="app-card" style={{ padding: 16 }}>
              <h2 className="acl-section-title">Whole server</h2>
              {data.server.map((g) => (
                <div key={g.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 13 }}>
                    <span>{g.name}</span>
                    <span style={{ fontWeight: 600, color: g.level === 'ok' ? 'inherit' : TONE[g.level].fg }}>
                      {g.used}{g.limit ? ` / ${g.limit}` : ''}
                    </span>
                  </div>
                  {g.limit > 0 && <Meter pct={g.pct} level={g.level} />}
                  <div className="acl-muted" style={{ fontSize: 12, marginTop: 2 }}>{g.detail}</div>
                </div>
              ))}
            </div>
            <div className="app-card" style={{ padding: 16 }}>
              <h2 className="acl-section-title">Client addresses</h2>
              {data.addresses.length === 0 ? (
                <p className="acl-empty">No address came near a per-address limit in the last hour.</p>
              ) : (
                <table className="acl-table">
                  <thead><tr><th>Address</th><th>Limit</th><th style={{ width: 150 }}>Peak</th><th>Refused</th></tr></thead>
                  <tbody>{data.addresses.map((a, i) => (
                    <tr key={`${a.address}-${a.limit_kind}-${i}`}>
                      <td><code>{a.address}</code></td>
                      <td className="acl-muted" style={{ fontSize: 12 }}>{a.limit_kind}</td>
                      <td><Meter pct={a.peak_pct} level={a.level} label={`${a.peak_pct} %`} /></td>
                      <td>{a.refused || '—'}</td>
                    </tr>
                  ))}</tbody>
                </table>
              )}
            </div>
          </div>

          <div className="app-card" style={{ padding: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <h2 className="acl-section-title" style={{ margin: 0 }}>All controls ({data.controls.length})</h2>
              <input className="acl-input" style={{ maxWidth: 280 }} placeholder="Search controls, settings…"
                value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search controls" />
            </div>
            {groups.length === 0 && <p className="acl-empty">No control matches “{q}”.</p>}
            {groups.map(([group, list]) => (
              <div key={group} style={{ marginTop: 16 }}>
                <h3 style={{ fontSize: 13, textTransform: 'uppercase', letterSpacing: '.04em', color: 'var(--text-secondary)', margin: '0 0 6px' }}>{group}</h3>
                <div style={{ overflowX: 'auto' }}>
                  <table className="acl-table">
                    <thead><tr>
                      <th>Control</th><th>Limit</th><th>Window</th><th>Applies to</th><th>At the limit</th><th>Set in</th>
                    </tr></thead>
                    <tbody>{list.map((c) => (
                      <tr key={c.id} title={c.protects} style={{ opacity: c.on ? 1 : 0.55 }}>
                        <td>
                          {c.name}
                          {c.per_account && <span className="acl-muted" style={{ fontSize: 11, marginLeft: 6 }}>· watched per account</span>}
                          {!c.on && <Chip level="near" text="Off" />}
                          <div className="acl-muted" style={{ fontSize: 12 }}>{c.protects}</div>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}><b>{c.limit ?? '—'}</b> <span className="acl-muted" style={{ fontSize: 12 }}>{c.unit}</span></td>
                        <td className="acl-muted" style={{ fontSize: 12 }}>{c.window}</td>
                        <td className="acl-muted" style={{ fontSize: 12 }}>{c.scope}</td>
                        <td style={{ fontSize: 12 }}>{c.action}</td>
                        <td><code style={{ fontSize: 11 }}>{c.setting}</code></td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function AccountTable({ rows, names, kinds, open, setOpen }: {
  rows: Account[]; names: Record<string, Control>; kinds: Record<string, AccountKind>;
  open: string; setOpen: (s: string) => void;
}) {
  const label = (id: string) => names[id]?.name ?? id;
  return (
    <table className="acl-table">
      <thead><tr><th>Account</th><th>Type</th><th>Status</th><th>Closest limit</th><th style={{ width: 200 }}>How close</th><th>Other limits</th></tr></thead>
      <tbody>{rows.map((a) => {
        const top = a.items[0];
        const isOpen = open === a.account;
        const kind = kinds[a.account.toLowerCase()] ?? 'customer';
        return (
          <Fragment key={a.account}>
            <tr style={{ cursor: 'pointer' }} onClick={() => setOpen(isOpen ? '' : a.account)}>
              <td><span aria-hidden style={{ display: 'inline-block', width: 14 }}>{isOpen ? '▾' : '▸'}</span><b>{a.account}</b></td>
              <td><span className={`acl-kind acl-kind--${kind}`} style={{ cursor: 'default' }}>{kindLabel(kind)}</span></td>
              <td><Chip level={a.level} text={TONE[a.level].label} /></td>
              <td>{top ? label(top.control) : '—'} <span className="acl-muted" style={{ fontSize: 12 }}>{top?.window}</span></td>
              <td>{top && <Meter pct={top.pct} level={top.level} label={`${top.used} / ${top.limit}`} />}</td>
              <td className="acl-muted" style={{ fontSize: 12 }}>
                {a.items.slice(1).map((i) => `${label(i.control)} ${i.pct} %`).join(' · ') || '—'}
              </td>
            </tr>
            {isOpen && (
              <tr><td colSpan={6} style={{ background: 'var(--bg-subtle)' }}>
                <table className="acl-table" style={{ background: 'transparent' }}>
                  <thead><tr><th>Limit</th><th>Window</th><th style={{ width: 200 }}>Used</th><th>Details</th></tr></thead>
                  <tbody>{a.items.map((i) => (
                    <tr key={i.control}>
                      <td>{label(i.control)}</td>
                      <td className="acl-muted" style={{ fontSize: 12 }}>{i.window}</td>
                      <td><Meter pct={i.pct} level={i.level} label={`${i.used} / ${i.limit}`} /></td>
                      <td className="acl-muted" style={{ fontSize: 12 }}>{i.detail || '—'}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </td></tr>
            )}
          </Fragment>
        );
      })}</tbody>
    </table>
  );
}

function Tile({ label, value, sub, level }: { label: string; value: string | number; sub?: string; level: Level }) {
  const t = TONE[level];
  return (
    <div className="app-card" style={{ padding: 16, borderLeft: `4px solid ${level === 'ok' ? 'var(--border)' : t.bar}` }}>
      <div className="acl-muted" style={{ fontSize: 12 }}>{label}</div>
      <div style={{ fontSize: 26, fontWeight: 600, color: level === 'ok' ? 'inherit' : t.fg }}>{value}</div>
      {sub && <div className="acl-muted" style={{ fontSize: 12 }}>{sub}</div>}
    </div>
  );
}

function Meter({ pct, level, label }: { pct: number; level: Level; label?: string }) {
  const w = Math.max(2, Math.min(100, pct));
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }} title={`${pct} % of the limit`}>
      <div style={{ flex: 1, height: 8, borderRadius: 4, background: 'var(--bg-subtle)', position: 'relative', overflow: 'hidden' }}>
        <div style={{ width: `${w}%`, height: '100%', borderRadius: 4, background: TONE[level].bar }} />
        <div style={{ position: 'absolute', left: '70%', top: 0, bottom: 0, width: 1, background: 'var(--border)' }} />
      </div>
      {label && <span style={{ fontSize: 12, whiteSpace: 'nowrap', minWidth: 54, textAlign: 'right' }}>{label}</span>}
    </div>
  );
}

function Chip({ level, text }: { level: Level; text: string }) {
  const t = TONE[level];
  return (
    <span style={{ fontSize: 12, fontWeight: 500, padding: '2px 8px', borderRadius: 999, marginLeft: 4,
      background: t.bg, color: t.fg, border: `1px solid ${t.bd}`, whiteSpace: 'nowrap' }}>{text}</span>
  );
}
