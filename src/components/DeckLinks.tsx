'use client';

import { useCallback, useEffect, useState } from 'react';
import { countryNames } from '@/lib/country';

/**
 * Personal links to the customer presentations (traceability-matrix deck_links.py, 2026-12-09).
 * One link per person opens every deck + the viewer until it expires; "Never" = my own link.
 * Data: GET/POST /api/presentations/links (staff only, US instance).
 */

interface Link {
  id: number; name: string; url: string; created_at: string; created_by: string;
  expires_at: string | null; cancelled_at: string | null; internal: boolean;
  status: 'active' | 'expired' | 'cancelled'; last_used_at: string | null;
  views: number; decks: number; slides_seen: number; minutes: number; last_view: string | null; deck_list: string[];
  start_deck?: string;   // '' / absent = opens the index (traceability 2026-12-15+)
  emailed_to?: string; emailed_at?: string | null;   // last Send e-mail (traceability 2026-12-16+)
  request_email?: string;   // the access request this link answered (traceability 2026-12-16+); To defaults to it
  greeting_name?: string;   // "Hello <name>,": first word of the Request access name, else of the link name
  countries?: string[];     // ISO codes the link was opened from (traceability 2026-12-16+); absent = older build
}
interface DeckChoice { slug: string; title: string; viewer: boolean }
interface AccessRequest { id: number; email: string; name: string; page: string; created_at: string; mailed: boolean }
interface Data {
  links: Link[]; requests?: AccessRequest[]; in_grace: boolean; grace_until: string | null; off: boolean; home_url: string;
  decks?: DeckChoice[];   // absent = an older traceability build: no start-presentation choice
  mail_on?: boolean;      // traceability can send e-mail; absent / false = only Copy and the mailto: fallback
}
interface Compose { link: Link; to: string; greeting: string; message: string }

const START_KEY = 'deckLinks.startDeck';   // the last start presentation chosen, per browser

const DAY_CHOICES = [4, 7, 14, 30];

// The e-mail traceability sends (deck_links._link_email): shown in full in the E-mail window. Keep the two in step.
const LINK_MAIL_SUBJECT = 'Your Orcanos presentations link';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "It is valid until 15 Jan 2027." — same text and date format (UTC, %d %b %Y) as the e-mail; '' = never expires. */
/** The address in a link name ("John (john@acme.com)" or just "john@acme.com"); '' if none. */
function emailIn(name: string): string {
  return /[^\s()<>,;]+@[^\s()<>,;]+\.[a-z]{2,}/i.exec(name || '')?.[0] ?? '';
}

/** "michael.hammond@ge.com" -> "Michael" (for "Hello …,"); '' when the part before @ has no letters-only first word. */
function firstNameOfEmail(email: string): string {
  const w = (email.split('@')[0] || '').split(/[._\-+]/)[0] || '';
  return /^[a-z]{2,}$/i.test(w) ? w[0].toUpperCase() + w.slice(1).toLowerCase() : '';
}

function linkValidity(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `It is valid until ${String(d.getUTCDate()).padStart(2, '0')} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}.`;
}

function when(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function left(iso: string | null): string {
  if (!iso) return 'Never expires';
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return 'Expired';
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  return d > 0 ? `${d} day${d === 1 ? '' : 's'} left` : `${h} hour${h === 1 ? '' : 's'} left`;
}

const PILL: Record<Link['status'], { bg: string; fg: string; label: string }> = {
  active: { bg: '#e7f6ec', fg: '#1e7a3e', label: 'Active' },
  expired: { bg: '#f3f1f6', fg: '#6b6480', label: 'Expired' },
  cancelled: { bg: '#fdecec', fg: '#b3261e', label: 'Cancelled' },
};

export default function DeckLinks() {
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState('');
  const [name, setName] = useState('');
  const [days, setDays] = useState<number>(4);
  const [custom, setCustom] = useState('');
  const [internal, setInternal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<Link | null>(null);
  const [copied, setCopied] = useState<number | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [confirm, setConfirm] = useState<number | null>(null);
  const [extend, setExtend] = useState<number | null>(null);
  const [forRequest, setForRequest] = useState<AccessRequest | null>(null);
  const [madeFor, setMadeFor] = useState('');
  const [startDeck, setStartDeck] = useState('');
  const [compose, setCompose] = useState<Compose | null>(null);
  const [sentTo, setSentTo] = useState('');

  useEffect(() => { try { setStartDeck(localStorage.getItem(START_KEY) || ''); } catch { /* ignore */ } }, []);
  function chooseStart(v: string) {
    setStartDeck(v);
    try { localStorage.setItem(START_KEY, v); } catch { /* ignore */ }
  }

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/presentations/links', { cache: 'no-store' });
      const d = await res.json();
      if (!res.ok) throw new Error(d.detail || `HTTP ${res.status}`);
      setData(d as Data);
      setErr('');
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function post(body: Record<string, unknown>): Promise<Link | null> {
    setBusy(true);
    try {
      const res = await fetch('/api/presentations/links', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.detail || `HTTP ${res.status}`);
      await load();
      return d as Link;
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      return null;
    } finally {
      setBusy(false);
    }
  }

  const chosenDays = days === -1 ? Math.max(0, Math.floor(Number(custom) || 0)) : days;

  async function create() {
    if (!name.trim() || (days === -1 && !chosenDays)) return;
    const l = await post({ name: name.trim(), days: chosenDays, internal, request_id: forRequest?.id,
      start_deck: decks.some((d) => d.slug === startDeck) ? startDeck : '' });
    if (l) {
      const to = forRequest?.email ?? '';
      setMade(l); setMadeFor(to); setName(''); setForRequest(null); setSentTo('');
      if (to && data?.mail_on) openCompose(l, to);
    }
  }

  function openCompose(l: Link, to = l.emailed_to || l.request_email || emailIn(l.name)) {
    setSentTo('');
    setCompose({ link: l, to, greeting: l.greeting_name || firstNameOfEmail(to), message: '' });
  }

  async function send() {
    if (!compose || !compose.to.trim()) return;
    const r = await post({ id: compose.link.id, action: 'send', to: compose.to.trim(), greeting_name: compose.greeting.trim(),
      message: compose.message });
    if (r) { setSentTo(compose.to.trim()); setCompose(null); }
  }

  async function copy(l: Link) {
    try { await navigator.clipboard.writeText(l.url); setCopied(l.id); setTimeout(() => setCopied(null), 1800); } catch { /* ignore */ }
  }

  // The index (orcanos-presentations) is the default; the other viewers (e.g. M&A) and every deck can be chosen.
  const decks = (data?.decks ?? []).filter((d) => d.slug !== 'presentations');
  const deckTitle = (slug?: string) => (slug ? decks.find((d) => d.slug === slug)?.title ?? slug : '');
  const links = (data?.links ?? []).filter((l) => showAll || l.status === 'active');
  const hidden = (data?.links.length ?? 0) - links.length;

  return (
    <div className="app-card" style={{ padding: 16, marginBottom: 16 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <h2 className="acl-section-title" style={{ margin: 0 }}>Personal links</h2>
        {data && (
          <span className="acl-muted" style={{ fontSize: 13 }}>
            {data.off ? 'Locking is switched off (DECK_LINKS_OFF) — every deck is open.'
              : data.in_grace ? `Old plain links still work until ${when(data.grace_until)} — after that only personal links open the decks.`
              : 'Decks open only through a personal link.'}
          </span>
        )}
      </div>
      <p className="acl-muted" style={{ fontSize: 13, margin: '6px 0 14px' }}>
        One link per person. It opens every presentation until it expires — on the index, or on the presentation you choose.
      </p>

      {(data?.requests?.length ?? 0) > 0 && (
        <div style={{ margin: '0 0 14px', padding: '10px 12px', borderRadius: 10, background: '#fff8ec', border: '1px solid #f3dfb8' }}>
          <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>
            Access requests ({data!.requests!.length}) <span className="acl-muted" style={{ fontWeight: 400 }}>
              — people who asked for a link on the locked page. Make a link, then e-mail it to them.</span>
          </div>
          {data!.requests!.map((r) => (
            <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '4px 0', fontSize: 13 }}>
              <a href={`mailto:${r.email}`} style={{ fontWeight: 600 }}>{r.email}</a>
              {r.name && <span>{r.name}</span>}
              <span className="acl-muted">{when(r.created_at)}{r.page ? ` · ${r.page}` : ''}{r.mailed ? '' : ' · not e-mailed (mail not set up)'}</span>
              <span style={{ marginLeft: 'auto', whiteSpace: 'nowrap' }}>
                <button className="acl-btn-cancel" onClick={() => { setForRequest(r); setName(r.name ? `${r.name} (${r.email})` : r.email); setInternal(false); }}>
                  Make link</button>{' '}
                <button className="acl-btn-cancel" disabled={busy} onClick={() => post({ id: r.id, action: 'dismiss' })}>Dismiss</button>
              </span>
            </div>
          ))}
        </div>
      )}

      {forRequest && (
        <p className="acl-muted" style={{ fontSize: 13, margin: '0 0 8px' }}>
          Making a link for the request from <b>{forRequest.email}</b>.{' '}
          <button className="acl-btn-cancel" onClick={() => { setForRequest(null); setName(''); }}>Not for a request</button>
        </p>
      )}

      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <input className="acl-input" style={{ flex: '1 1 260px', minWidth: 220 }} placeholder="Who is it for? e.g. Acme – John Smith"
          value={name} maxLength={120} onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') create(); }} />
        <select className="acl-select" value={days} aria-label="Valid for"
          onChange={(e) => { const v = Number(e.target.value); setDays(v); if (v === 0) setInternal(true); }}>
          {DAY_CHOICES.map((d) => <option key={d} value={d}>Valid {d} days</option>)}
          <option value={-1}>Other number of days…</option>
          <option value={0}>Never expires</option>
        </select>
        {days === -1 && (
          <input className="acl-input" style={{ width: 90 }} type="number" min={1} max={3650} placeholder="Days"
            value={custom} onChange={(e) => setCustom(e.target.value)} />
        )}
        {decks.length > 0 && (
          <select className="acl-select" value={decks.some((d) => d.slug === startDeck) ? startDeck : ''}
            aria-label="Opens on" title="Where the link opens. The index and every other presentation stay available."
            onChange={(e) => chooseStart(e.target.value)} style={{ maxWidth: 280 }}>
            <option value="">Opens on: the index (all presentations)</option>
            {decks.map((d) => <option key={d.slug} value={d.slug}>Opens on: {d.title}</option>)}
          </select>
        )}
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}
          title="For you or Orcanos staff: this link's views are left out of the statistics">
          <input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} />
          Internal (not counted)
        </label>
        <button className="btn-primary" disabled={busy || !name.trim() || (days === -1 && !chosenDays)} onClick={create}>
          Create link
        </button>
      </div>

      {made && (
        <div style={{ marginTop: 12, padding: '10px 12px', borderRadius: 10, background: '#f4eefb',
          display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 13 }}>Link for <b>{made.name}</b> ({left(made.expires_at).toLowerCase()}
            {made.start_deck ? `, opens on ${deckTitle(made.start_deck)}` : ''}):</span>
          <code style={{ fontSize: 13, userSelect: 'all' }}>{made.url}</code>
          <button className="acl-btn-cancel" onClick={() => copy(made)}>{copied === made.id ? 'Copied ✓' : 'Copy'}</button>
          {madeFor && !data?.mail_on && (
            <a className="acl-btn-cancel" style={{ textDecoration: 'none' }}
              href={`mailto:${madeFor}?subject=${encodeURIComponent('Your Orcanos presentations link')}&body=${encodeURIComponent(
                `Hello,\n\nHere is your personal link to the Orcanos presentations (${left(made.expires_at).toLowerCase()}):\n${made.url}\n\nBest regards,\nOrcanos`)}`}>
              E-mail it to {madeFor}</a>
          )}
          {data?.mail_on && made.status === 'active' && compose?.link.id !== made.id && (
            <button className="acl-btn-cancel" onClick={() => openCompose(made, madeFor)}>Send e-mail…</button>
          )}
          <button className="acl-btn-cancel" aria-label="Close" onClick={() => setMade(null)} style={{ marginLeft: 'auto' }}>×</button>
        </div>
      )}

      {compose && (
        <div className="acl-overlay" onClick={() => !busy && setCompose(null)}>
          <div className="acl-modal" role="dialog" aria-modal="true" aria-labelledby="deck-send-title"
            style={{ width: 640 }} onClick={(e) => e.stopPropagation()}>
            <div className="acl-header">
              <div>
                <h2 id="deck-send-title">E-mail the link</h2>
                <span className="acl-header-sub">Link made for: {compose.link.name}</span>
              </div>
              <button className="acl-close" aria-label="Close" onClick={() => setCompose(null)}>✕</button>
            </div>
            <div style={{ padding: '14px 20px 18px', overflowY: 'auto' }}>
              {/* Envelope */}
              <div style={{ display: 'grid', gridTemplateColumns: '64px 1fr', gap: '8px 10px', alignItems: 'center', fontSize: 13 }}>
                <label htmlFor="deck-send-to" className="acl-muted">To</label>
                <input id="deck-send-to" className="acl-input" type="email" autoFocus
                  placeholder="name@company.com" value={compose.to} maxLength={160}
                  onChange={(e) => setCompose({ ...compose, to: e.target.value })} />
                {!compose.to.trim() && (
                  <><span /><span className="acl-muted" style={{ fontSize: 12, marginTop: -4 }}>
                    Type who it goes to — nothing is sent until you do.</span></>
                )}
                <span className="acl-muted">Cc</span>
                <span>you (replies come to you too)</span>
                <span className="acl-muted">Subject</span>
                <span style={{ fontWeight: 600 }}>{LINK_MAIL_SUBJECT}</span>
              </div>

              {/* Body: what traceability sends (deck_links._link_email). Greeting + message are editable; the rest is fixed. */}
              <div style={{ marginTop: 14, padding: '16px 18px', borderRadius: 'var(--radius)', border: '1px solid var(--border)',
                background: 'var(--bg-surface)', fontFamily: 'Segoe UI, Arial, sans-serif', fontSize: 14, lineHeight: 1.5,
                color: 'var(--text-primary)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '0 0 12px' }}>
                  <label htmlFor="deck-send-hello">Hello</label>
                  <input id="deck-send-hello" className="acl-input" style={{ width: 160 }} placeholder="(no name)"
                    aria-label="Name in the greeting" value={compose.greeting} maxLength={40}
                    onChange={(e) => setCompose({ ...compose, greeting: e.target.value })} />,
                </div>
                <textarea className="acl-input" rows={3} aria-label="Your message"
                  style={{ width: '100%', resize: 'vertical', fontFamily: 'inherit', fontSize: 14, margin: '0 0 12px' }}
                  placeholder={'Optional message, e.g. "As promised in our call, here are the presentations."'}
                  value={compose.message} maxLength={2000} onChange={(e) => setCompose({ ...compose, message: e.target.value })} />
                <p style={{ margin: '0 0 12px' }}>
                  Here is your personal link to the Orcanos presentations. {linkValidity(compose.link.expires_at)}
                </p>
                <p style={{ margin: '0 0 12px' }}>
                  <span style={{ display: 'inline-block', padding: '10px 18px', borderRadius: 'var(--radius)',
                    background: 'var(--accent-primary)', color: 'var(--bg-surface)', fontWeight: 600 }}>
                    Open the presentations</span>
                </p>
                <p style={{ margin: '0 0 12px', fontSize: 12, color: 'var(--text-secondary)', wordBreak: 'break-all' }}>
                  Or copy this address: {compose.link.url}
                </p>
                <p style={{ margin: 0 }}>Best regards,<br />Orcanos Team</p>
              </div>

              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
                <button className="acl-btn-cancel" onClick={() => setCompose(null)}>Cancel</button>
                <button className="btn-primary" disabled={busy || !compose.to.trim()} onClick={send}>{busy ? 'Sending…' : 'Send'}</button>
              </div>
            </div>
          </div>
        </div>
      )}
      {sentTo && !compose && (
        <p style={{ fontSize: 13, marginTop: 10, color: '#1e7a3e' }}>E-mail sent to <b>{sentTo}</b>.</p>
      )}

      {err && <p className="acl-error" style={{ marginTop: 12 }}>{err}</p>}

      {data && (
        <div style={{ marginTop: 16 }}>
          {links.length === 0 ? (
            <p className="acl-empty">{data.links.length ? 'No active links.' : 'No links yet.'}</p>
          ) : (
            <table className="acl-table">
              <thead>
                <tr><th>Person</th><th>Status</th><th>Expires</th><th>E-mail sent</th><th>Last opened</th><th>From</th><th>Read</th><th style={{ width: 290 }} /></tr>
              </thead>
              <tbody>
                {links.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{l.name}{l.internal && <span className="acl-muted" style={{ fontWeight: 400 }}> · internal</span>}</div>
                      <div className="acl-muted" style={{ fontSize: 12 }}>Made {when(l.created_at)}{l.created_by ? ` by ${l.created_by}` : ''}
                        {l.start_deck ? ` · opens on ${deckTitle(l.start_deck)}` : ''}</div>
                    </td>
                    <td>
                      <span style={{ padding: '2px 10px', borderRadius: 999, fontSize: 12, fontWeight: 600,
                        background: PILL[l.status].bg, color: PILL[l.status].fg }}>{PILL[l.status].label}</span>
                    </td>
                    <td>
                      <div>{l.expires_at ? when(l.expires_at) : 'Never'}</div>
                      {l.status === 'active' && <div className="acl-muted" style={{ fontSize: 12 }}>{left(l.expires_at)}</div>}
                    </td>
                    <td>
                      {l.emailed_to ? (
                        <>
                          <div style={{ fontWeight: 600 }}>✓ Sent{l.emailed_at ? ` ${when(l.emailed_at)}` : ''}</div>
                          <div className="acl-muted" style={{ fontSize: 12 }}>to {l.emailed_to}</div>
                        </>
                      ) : <span className="acl-muted">Not sent</span>}
                    </td>
                    <td className="acl-muted">{when(l.last_view || l.last_used_at)}</td>
                    <td>{countryNames(l.countries) || <span className="acl-muted">—</span>}</td>
                    <td title={l.deck_list.join(', ')}>
                      {l.views ? `${l.views} visit${l.views === 1 ? '' : 's'} · ${l.decks} deck${l.decks === 1 ? '' : 's'} · ${l.slides_seen} slides · ${l.minutes} min`
                        : <span className="acl-muted">Not opened yet</span>}
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {l.status !== 'cancelled' && (
                        <>
                          <button className="acl-btn-cancel" onClick={() => copy(l)}>{copied === l.id ? 'Copied ✓' : 'Copy link'}</button>{' '}
                          {data.mail_on && l.status === 'active' && (
                            <><button className="acl-btn-cancel" onClick={() => openCompose(l)}>E-mail</button>{' '}</>
                          )}
                          {extend === l.id ? (
                            <select className="acl-select" autoFocus defaultValue="" aria-label="New expiry"
                              onBlur={() => setExtend(null)}
                              onChange={async (e) => { const v = Number(e.target.value); setExtend(null); await post({ id: l.id, action: 'expiry', days: v }); }}>
                              <option value="" disabled>Valid from today for…</option>
                              {[...DAY_CHOICES, 90].map((d) => <option key={d} value={d}>{d} days</option>)}
                              <option value={0}>Never expires</option>
                            </select>
                          ) : (
                            <button className="acl-btn-cancel" onClick={() => setExtend(l.id)}>Extend</button>
                          )}{' '}
                          {confirm === l.id ? (
                            <>
                              <button className="btn-danger-sm" disabled={busy}
                                onClick={async () => { setConfirm(null); await post({ id: l.id, action: 'cancel' }); }}>Stop it</button>{' '}
                              <button className="acl-btn-cancel" onClick={() => setConfirm(null)}>Keep</button>
                            </>
                          ) : (
                            <button className="acl-btn-cancel" style={{ color: '#b3261e' }} onClick={() => setConfirm(l.id)}>Cancel</button>
                          )}
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {(hidden > 0 || showAll) && (
            <button className="acl-btn-cancel" style={{ marginTop: 10 }} onClick={() => setShowAll(!showAll)}>
              {showAll ? 'Show active only' : `Show expired and cancelled (${hidden})`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
