'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  ACCESS_LABELS,
  flagsOf,
  toggleFlag,
  type AccessFlag,
  type LimitedAccess,
} from '@/lib/console-access-key';

/**
 * Who may sign in to this console, and what they may do there.
 *
 * Access (1.15.0): **Admin is not set here — it comes from Orcanos.** At sign-in `QW_Login` says
 * whether the person is an Orcanos admin; if so they get everything and the boxes do not matter.
 * Anyone else (Professional Services) gets the boxes ticked here: View / Change / Create /
 * Ask Paul, which are nested (`lib/console-access-key.ts`) so they tick and untick each other.
 * Nothing ticked and not an Orcanos admin = cannot sign in.
 *
 * Removing someone keeps their `users` row (shared with QMS) and only takes them off the list.
 */

interface StaffRow {
  id: number;
  email: string;
  display_name: string | null;
  role: string;
  orcanos_user_name: string | null;
  orcanos_account: string | null;
  last_login_at: string | null;
  listed: boolean;
  level: LimitedAccess | null;
  /** What Orcanos said at their last sign-in; null = not signed in since 1.15.0. */
  orcanos_admin: boolean | null;
}

const FLAGS: Array<{ key: AccessFlag; label: string; title: string }> = [
  { key: 'view', label: 'View', title: 'See accounts, their settings and spend. Change nothing.' },
  { key: 'change', label: 'Change', title: 'Edit existing accounts: module licences in traceability, settings, credentials, type, credit limits.' },
  { key: 'create', label: 'Create', title: 'Create accounts — without an Ask Paul database. Includes Change.' },
  { key: 'ask_paul', label: 'Ask Paul', title: 'Also create Ask Paul databases (a billable Supabase project). Needs Create.' },
];

/** The four boxes. Ticking one ticks what it needs; unticking one unticks what needs it. */
function AccessChecks({
  value,
  disabled,
  muted,
  onChange,
}: {
  value: LimitedAccess | null;
  disabled?: boolean;
  /** An Orcanos admin: the boxes are kept but do not apply. */
  muted?: boolean;
  onChange: (next: LimitedAccess | null) => void;
}) {
  const flags = flagsOf(value);
  return (
    <span
      className={`acl-access${muted ? ' acl-access--muted' : ''}`}
      title={muted ? 'Orcanos admin: full access, these apply only if Orcanos stops calling them an admin.' : undefined}
    >
      {FLAGS.map((f) => (
        <label key={f.key} className="acl-check acl-access-box" title={muted ? undefined : f.title}>
          <input
            type="checkbox"
            checked={flags[f.key]}
            disabled={disabled}
            onChange={(e) => onChange(toggleFlag(value, f.key, e.target.checked))}
          />{' '}
          {f.label}
        </label>
      ))}
    </span>
  );
}

function status(r: StaffRow): { label: string; cls: string; sub?: string } {
  if (!r.listed) return { label: 'Removed', cls: 'acl-badge acl-badge--muted' };
  if (!r.orcanos_user_name) return { label: 'No Orcanos username', cls: 'acl-badge acl-badge--warn' };
  if (r.orcanos_admin === true) return { label: 'Orcanos admin', cls: 'acl-badge', sub: 'full access' };
  if (r.orcanos_admin === false) {
    return r.level
      ? { label: 'Can sign in', cls: 'acl-badge', sub: ACCESS_LABELS[r.level] }
      : { label: 'No permissions', cls: 'acl-badge acl-badge--warn', sub: 'not an Orcanos admin — tick at least View' };
  }
  return { label: 'Not signed in yet', cls: 'acl-badge acl-badge--muted' };
}

export default function StaffClient() {
  const [rows, setRows] = useState<StaffRow[] | null>(null);
  const [domain, setDomain] = useState('orcanos.com');
  const [me, setMe] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [newAccess, setNewAccess] = useState<LimitedAccess | null>(null);
  const [editing, setEditing] = useState<{ id: number; value: string } | null>(null);
  const [showRemoved, setShowRemoved] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/staff', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || `HTTP ${res.status}`);
      setRows(data.staff);
      setDomain(data.domain);
      setMe(data.me);
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function call(url: string, method: string, body?: unknown, ok?: string) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || `HTTP ${res.status}`);
      if (ok) setMsg({ ok: true, text: ok });
      await load();
      return true;
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add() {
    const added = await call(
      '/api/staff',
      'POST',
      { email, display_name: name, orcanos_user_name: username, access: newAccess },
      newAccess
        ? `${email} can now sign in with their Orcanos password: full access if they are an Orcanos admin, else ${ACCESS_LABELS[newAccess]}.`
        : `${email} can now sign in with their Orcanos password if they are an Orcanos admin.`,
    );
    if (added) {
      setEmail('');
      setName('');
      setUsername('');
      setNewAccess(null);
    }
  }

  async function changeAccess(r: StaffRow, next: LimitedAccess | null) {
    await call(
      `/api/staff/${r.id}`,
      'PATCH',
      { access: next },
      `${r.email}: ${next ? ACCESS_LABELS[next] : 'no permissions'} when not an Orcanos admin.`,
    );
  }

  async function saveUsername() {
    if (!editing) return;
    const done = await call(`/api/staff/${editing.id}`, 'PATCH', { orcanos_user_name: editing.value }, 'Saved.');
    if (done) setEditing(null);
  }

  async function remove(r: StaffRow) {
    const qms = r.role === 'admin' ? ' This also removes their platform admin role in Ask Paul.' : '';
    if (!window.confirm(`Remove console access for ${r.email}?${qms}`)) return;
    await call(`/api/staff/${r.id}`, 'DELETE', undefined, `${r.email} can no longer sign in.`);
  }

  const visible = (rows ?? []).filter((r) => showRemoved || r.listed);
  const removedCount = (rows ?? []).filter((r) => !r.listed).length;
  const canAdd = email.trim().toLowerCase().endsWith(`@${domain}`) && username.trim() !== '';

  return (
    <>
      <div className="app-page-header">
        <div>
          <h1>Staff</h1>
          <p className="app-page-sub">
            Who can sign in to this console, and what they may do. Everyone signs in with their
            Orcanos password. An <b>Orcanos admin</b> gets full access; anyone else gets the
            permissions ticked here. Every screen opens to them — Usage, Presentations (and making
            presentation links), Security, Notices, Audit log, Disaster recovery, ISO 27001,
            Website, Handbook — except Staff, Credits and Environment, which stay with Orcanos admins.
            View reads; Change and up may also edit (accounts, notices, ISO 27001 answers).
          </p>
        </div>
      </div>

      <div className="app-card" style={{ padding: 24, marginBottom: 18, maxWidth: 760 }}>
        <h3 className="acl-section-title">Add a person</h3>
        <div className="acl-field-row">
          <label className="acl-label" htmlFor="st-email">Email</label>
          <input id="st-email" className="acl-input" type="email" placeholder={`name@${domain}`}
                 value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="acl-field-row">
          <label className="acl-label" htmlFor="st-user">Orcanos username</label>
          <input id="st-user" className="acl-input" placeholder="e.g. jane.doe" autoComplete="off"
                 value={username} onChange={(e) => setUsername(e.target.value)} />
        </div>
        <div className="acl-field-row">
          <label className="acl-label" htmlFor="st-name">Name <span className="acl-muted">(optional)</span></label>
          <input id="st-name" className="acl-input" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="acl-field-row">
          <span className="acl-label">Permissions <span className="acl-muted">(if not an Orcanos admin)</span></span>
          <AccessChecks value={newAccess} disabled={busy} onChange={setNewAccess} />
        </div>
        <p className="acl-hint">
          <b>View</b> sees accounts and changes nothing. <b>Change</b> edits existing accounts — module
          licences, settings, credentials. <b>Create</b> also creates accounts, without a database.{' '}
          <b>Ask Paul</b> also creates Ask Paul databases, which are billable. Deleting and moving
          accounts, and every other screen, are for Orcanos admins only. Leave all unticked for
          someone who is an Orcanos admin.
        </p>
        <p className="acl-hint">
          The username must be exactly the one they use to sign in to Orcanos. Their password is
          checked against it, not against what they type on the sign-in screen. They can then sign
          in with either their email or that username.
        </p>
        <div style={{ marginTop: 12 }}>
          <button className="btn-primary" onClick={() => void add()} disabled={busy || !canAdd}>
            {busy ? 'Saving…' : 'Add'}
          </button>
        </div>
      </div>

      {msg && <div className={msg.ok ? 'acl-hint acl-hint--ok' : 'acl-error'} style={{ marginBottom: 14 }}>{msg.text}</div>}

      <div className="app-card">
        <div className="acl-toolbar">
          <span className="acl-muted">{rows ? `${visible.length} shown` : ''}</span>
          <span style={{ flex: 1 }} />
          {removedCount > 0 && (
            <label className="acl-check">
              <input type="checkbox" checked={showRemoved} onChange={(e) => setShowRemoved(e.target.checked)} />{' '}
              Show removed ({removedCount})
            </label>
          )}
        </div>
        <table className="acl-table">
          <thead>
            <tr>
              <th>Email</th>
              <th>Orcanos username</th>
              <th title="Used when Orcanos does not call them an admin">Permissions</th>
              <th>Status</th>
              <th>Last sign-in</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows === null && (
              <tr><td colSpan={6} className="acl-empty">Loading…</td></tr>
            )}
            {rows && visible.length === 0 && (
              <tr><td colSpan={6} className="acl-empty">Nobody yet.</td></tr>
            )}
            {visible.map((r) => {
              const st = status(r);
              const isEditing = editing?.id === r.id;
              return (
                <tr key={r.id}>
                  <td>
                    {r.email}
                    {r.display_name && <div className="acl-muted">{r.display_name}</div>}
                  </td>
                  <td>
                    {isEditing ? (
                      <span className="acl-inline-actions">
                        <input className="acl-input" value={editing.value} autoFocus
                               onChange={(e) => setEditing({ id: r.id, value: e.target.value })}
                               onKeyDown={(e) => { if (e.key === 'Enter') void saveUsername(); if (e.key === 'Escape') setEditing(null); }} />
                        <button className="btn-sm" disabled={busy || !editing.value.trim()} onClick={() => void saveUsername()}>Save</button>
                        <button className="btn-sm" onClick={() => setEditing(null)}>Cancel</button>
                      </span>
                    ) : (
                      r.orcanos_user_name || <span className="acl-muted">—</span>
                    )}
                  </td>
                  <td>
                    <AccessChecks
                      value={r.level}
                      disabled={busy || !r.listed}
                      muted={r.orcanos_admin === true}
                      onChange={(next) => void changeAccess(r, next)}
                    />
                  </td>
                  <td>
                    <span className={st.cls}>{st.label}</span>
                    {st.sub && <div className="acl-muted">{st.sub}</div>}
                    {r.orcanos_account && <div className="acl-muted">tenant {r.orcanos_account}</div>}
                  </td>
                  <td className="acl-muted">{r.last_login_at ? new Date(r.last_login_at).toLocaleString() : '—'}</td>
                  <td>
                    <div className="acl-row-actions">
                      {r.listed ? (
                        <>
                          {!isEditing && (
                            <button className="btn-sm" disabled={busy}
                                    onClick={() => setEditing({ id: r.id, value: r.orcanos_user_name ?? '' })}>
                              {r.orcanos_user_name ? 'Change username' : 'Set username'}
                            </button>
                          )}
                          {r.id !== me && (
                            <button className="btn-danger-sm" disabled={busy} onClick={() => void remove(r)}>Remove</button>
                          )}
                        </>
                      ) : (
                        <button className="btn-sm" disabled={busy}
                                onClick={() => void call(`/api/staff/${r.id}`, 'PATCH', { restore: true }, `${r.email} restored.`)}>
                          Restore
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
