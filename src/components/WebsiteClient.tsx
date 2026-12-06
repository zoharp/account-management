'use client';

import { useEffect, useState } from 'react';
import { AreaChart, Tiles, fillDays } from '@/components/UsageClient';

/**
 * Visits to the marketing site (traceability.orcanos.ai — homepage + every product page).
 * Data: traceability-matrix `site_events` via GET /api/website (staff only). The beacon is added
 * to EVERY page at build time (marketing/landing/landing.py), so a new page shows here as soon as
 * it is deployed — with 0 until someone opens it. No cookies: a "view" is one page load, a
 * "visitor" a salted IP hash. Walkthrough = a click on a Book a walkthrough link (orcanos.com
 * schedule-demo); every one carries utm_content = nav|hero|close-<page>.
 */

type Row = Record<string, string | number | null>;
interface Sum {
  views: number; visitors: number; avg_seconds: number; avg_scroll: number; bounce_pct: number;
  clicks: number; demo_clicks: number; demo_views: number; conversion_pct: number; login_clicks: number;
}
interface PageRow extends Sum { path: string; title: string; removed?: boolean; server_hits: number; last_view: string }
interface Stats {
  since: string; days: number; path: string; totals: Sum; previous: Sum;
  returning_visitors: number; pages_per_visitor: number; pages: PageRow[];
  by_day: Row[]; by_hour: Row[]; scroll_reached: Record<string, number>; entry_pages: Row[];
  by_referrer: Row[]; by_country: Row[]; by_device: Row[]; by_language: Row[]; by_campaign: Row[];
  clicks: Row[]; bots: number;
  area: string; areas: Record<string, number>; new_visitors: number;
  by_region: Row[]; by_city: Row[]; by_network: Row[]; by_timezone: Row[];
}

// "EU" = the 27 EU members + Norway, Iceland, Liechtenstein, UK, Switzerland (server: landing_analytics.EU).
const AREAS: [string, string, string][] = [
  ['', 'All', 'Every visitor'],
  ['eu', 'EU', 'The 27 EU countries + UK, Switzerland, Norway, Iceland, Liechtenstein'],
  ['us', 'US', 'United States'],
  ['il', 'IL', 'Israel'],
  ['other', 'Other', 'Every other country, and visitors whose country is unknown'],
];
const AREA_KEY = 'website.area';

const RANGES = [7, 30, 90, 365, 3650];
const GRID2: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 };
const INK = 'var(--accent-primary)';
const dur = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`);
const short = (p: string) => p.replace(/^\//, '').replace(/\.html$/, '').replace(/^product-/, '') || p;

export default function WebsiteClient() {
  const [region, setRegion] = useState('');
  const [regions, setRegions] = useState<string[]>([]);
  const [days, setDays] = useState(30);
  const [path, setPath] = useState('');
  const [area, setArea] = useState<string | null>(null);   // null until the saved choice is read (no SSR mismatch)
  useEffect(() => { try { setArea(localStorage.getItem(AREA_KEY) || ''); } catch { setArea(''); } }, []);
  const [data, setData] = useState<Stats | null>(null);
  const [pageList, setPageList] = useState<PageRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (area === null) return;
    let off = false;
    (async () => {
      setLoading(true);
      setErr('');
      try {
        const q = new URLSearchParams({ days: String(days) });
        if (region) q.set('region', region);
        if (path) q.set('path', path);
        if (area) q.set('area', area);
        const res = await fetch(`/api/website?${q}`, { cache: 'no-store' });
        const d = await res.json();
        if (off) return;
        if (d.regions) setRegions(d.regions);
        if (!region && d.region) setRegion(d.region);
        if (!res.ok) throw new Error(
          res.status === 501
            ? 'This region runs a version without website tracking yet — deploy traceability-matrix first.'
            : d.detail || `HTTP ${res.status}`);
        setData(d as Stats);
        if (!path) setPageList((d as Stats).pages);
      } catch (e) {
        if (!off) setErr(e instanceof Error ? e.message : String(e));
      }
      if (!off) setLoading(false);
    })();
    return () => { off = true; };
  }, [region, days, path, area]);
  const pickArea = (a: string) => { setArea(a); try { localStorage.setItem(AREA_KEY, a); } catch { /* private mode */ } };

  const t = data?.totals;
  const p = data?.previous;
  const title = path ? (pageList.find((x) => x.path === path)?.title || path) : 'All pages';
  const days_ = fillDays(data?.by_day ?? [], (data?.since ?? '').slice(0, 10));

  return (
    <>
      <div className="app-page-header">
        <div>
          <h1>Website</h1>
          <p className="app-page-sub">
            Visits to the marketing site — the homepage and every product page, new ones included.
            No cookies; visitors are counted by a hashed IP address. Bots are left out.
          </p>
        </div>
      </div>

      <div className="acl-toolbar" style={{ gap: 12, flexWrap: 'wrap' }}>
        {path && <button className="acl-btn-cancel" onClick={() => setPath('')}>← All pages</button>}
        <select className="acl-select" value={path} onChange={(e) => setPath(e.target.value)} aria-label="Page">
          <option value="">All pages</option>
          {pageList.map((x) => <option key={x.path} value={x.path}>{short(x.path)}</option>)}
        </select>
        {regions.length > 1 && (
          <select className="acl-select" value={region} onChange={(e) => setRegion(e.target.value)} aria-label="Region">
            {regions.map((r) => <option key={r} value={r}>{r.toUpperCase()}</option>)}
          </select>
        )}
        <select className="acl-select" value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Period">
          {RANGES.map((d) => <option key={d} value={d}>{d === 3650 ? 'All time' : `Last ${d} days`}</option>)}
        </select>
      </div>

      <div role="group" aria-label="Visitors from" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '4px 0 16px' }}>
        {AREAS.map(([k, label, tip]) => {
          const on = area === k;
          const n = data?.areas?.[k || 'all'];
          return (
            <button key={k || 'all'} type="button" title={tip} aria-pressed={on} onClick={() => pickArea(k)}
              style={{ padding: '5px 12px', borderRadius: 999, fontSize: 13, cursor: 'pointer',
                border: `1px solid ${on ? INK : 'var(--border)'}`, fontWeight: on ? 600 : 400,
                background: on ? INK : 'var(--bg-surface)', color: on ? '#fff' : 'var(--text-primary)' }}>
              {label}{n !== undefined && <span style={{ opacity: 0.75, marginLeft: 6 }}>{n}</span>}
            </button>
          );
        })}
      </div>

      {err && <p className="acl-error">{err}</p>}
      {loading && !data && <p className="acl-empty">Loading…</p>}

      {!err && data && t && p && (
        <div style={{ opacity: loading ? 0.6 : 1 }}>
          {path && <h2 className="acl-section-title" style={{ marginBottom: 12 }}>{title} <span className="acl-muted">{path}</span></h2>}
          <Tiles note="vs period before" items={[
            ['Page views', t.views, p.views],
            ['Visitors', t.visitors, p.visitors],
            ['Walkthrough clicks', t.demo_clicks, p.demo_clicks],
            ['Conversion', `${t.conversion_pct}%`],
            ['Avg. time on page', dur(t.avg_seconds)],
            ['Avg. scroll depth', `${t.avg_scroll}%`],
            ['Bounce', `${t.bounce_pct}%`],
            ['New visitors', data.new_visitors],
            ['Returning visitors', data.returning_visitors],
            ['Pages per visitor', data.pages_per_visitor],
            ['Log in clicks', t.login_clicks, p.login_clicks],
          ]} />

          <div style={GRID2}>
            <AreaChart title="Page views per day" rows={days_} k="views" unit="views" />
            <AreaChart title="Walkthrough clicks per day" rows={days_} k="demo_clicks" unit="clicks" />
            <AreaChart title="New visitors per day" rows={days_} k="new_visitors" unit="visitors" />
            <AreaChart title="Returning visitors per day" rows={days_} k="returning_visitors" unit="visitors" />
          </div>

          <div className="app-card" style={{ padding: 16, marginBottom: 16 }}>
            <h2 className="acl-section-title">Companies and networks <span className="acl-muted" style={{ fontWeight: 400, fontSize: 12 }}>
              who owns the visitor's internet connection — a company name when they browse from the office, the provider at home or on mobile</span></h2>
            {data.by_network.length === 0 ? <p className="acl-empty">—</p> : (
              <div style={{ overflowX: 'auto' }}>
                <table className="acl-table">
                  <thead><tr><th>Network</th><th>Country</th><th>Views</th><th>Visitors</th><th>Pages</th></tr></thead>
                  <tbody>
                    {data.by_network.map((r, i) => (
                      <tr key={i}>
                        <td style={{ fontWeight: 500 }}>{r.network}</td><td>{r.country || '—'}</td>
                        <td>{r.views}</td><td>{r.visitors}</td>
                        <td className="acl-muted" style={{ fontSize: 12 }}>
                          {String(r.pages || '').split(',').filter(Boolean).map(short).join(', ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {!path && (
            <div className="app-card" style={{ padding: 16, marginBottom: 16 }}>
              <h2 className="acl-section-title">Pages <span className="acl-muted" style={{ fontWeight: 400, fontSize: 12 }}>
                every page on the site, opened or not · click one for its details</span></h2>
              <div style={{ overflowX: 'auto' }}>
                <table className="acl-table">
                  <thead><tr>
                    <th>Page</th><th>Views</th><th>Visitors</th><th>Avg. time</th><th>Scroll</th><th>Bounce</th>
                    <th>Walkthrough</th><th>Conv.</th><th title="Server-side page loads (incl. no-JS visitors)">Loads</th><th>Last view (UTC)</th>
                  </tr></thead>
                  <tbody>
                    {data.pages.map((r) => (
                      <tr key={r.path} style={{ cursor: 'pointer', opacity: r.views ? 1 : 0.6 }} onClick={() => setPath(r.path)}>
                        <td>
                          <a href="#" onClick={(e) => { e.preventDefault(); setPath(r.path); }}>{r.title}</a>
                          <div className="acl-muted" style={{ fontSize: 11 }}>{r.path}{r.removed ? ' · no longer on the site' : ''}</div>
                        </td>
                        <td><Bar v={r.views} max={Math.max(1, ...data.pages.map((x) => x.views))} /></td>
                        <td>{r.visitors}</td><td>{r.views ? dur(r.avg_seconds) : '—'}</td>
                        <td>{r.views ? `${r.avg_scroll}%` : '—'}</td><td>{r.views ? `${r.bounce_pct}%` : '—'}</td>
                        <td>{r.demo_clicks}</td><td>{r.views ? `${r.conversion_pct}%` : '—'}</td>
                        <td className="acl-muted">{r.server_hits}</td>
                        <td className="acl-muted">{(r.last_view || '').replace('T', ' ').slice(0, 16) || 'never'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="app-card" style={{ padding: 16, marginBottom: 16 }}>
            <h2 className="acl-section-title">Clicks <span className="acl-muted" style={{ fontWeight: 400, fontSize: 12 }}>
              what people clicked, and where on the page</span></h2>
            {data.clicks.length === 0 ? <p className="acl-empty">No clicks in this period.</p> : (
              <div style={{ overflowX: 'auto' }}>
                <table className="acl-table">
                  <thead><tr>{!path && <th>Page</th>}<th>Link</th><th>Section</th><th>Goes to</th><th>Clicks</th></tr></thead>
                  <tbody>
                    {data.clicks.map((r, i) => {
                      const demo = String(r.href).includes('schedule-demo');
                      return (
                        <tr key={i}>
                          {!path && <td>{short(String(r.path))}</td>}
                          <td style={{ fontWeight: demo ? 600 : 400 }}>{r.label || '—'}</td>
                          <td>{r.section || '—'}</td>
                          <td className="acl-muted" style={{ maxWidth: 320, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                            title={String(r.href)}>{demo ? `walkthrough · ${utmContent(String(r.href))}` : String(r.href || '—')}</td>
                          <td>{r.clicks}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div style={GRID2}>
            <Breakdown title="Came from" rows={data.by_referrer} k="referrer" v="views" />
            <Breakdown title="Country" rows={data.by_country} k="country" v="views" />
            <Breakdown title="City" rows={data.by_city.map((r) => ({ ...r, place: [r.city, r.region !== r.city ? r.region : '', r.country].filter(Boolean).join(', ') }))} k="place" v="views" />
            <Breakdown title="Region / state" rows={data.by_region.map((r) => ({ ...r, place: `${r.region}, ${r.country}` }))} k="place" v="views" />
            <Breakdown title="Time zone" rows={data.by_timezone} k="timezone" v="views" />
            <Breakdown title="Device" rows={data.by_device} k="device" v="views" />
            <Breakdown title="Language" rows={data.by_language} k="language" v="views" />
            {!path && <Breakdown title="First page of the visit" rows={data.entry_pages.map((r) => ({ ...r, path: short(String(r.path)) }))} k="path" v="visitors" />}
            <ScrollCard reached={data.scroll_reached} views={t.views} />
            <HourCard rows={data.by_hour} />
          </div>

          <div className="app-card" style={{ padding: 16, marginTop: 16 }}>
            <h2 className="acl-section-title">Campaign (UTM) — how visitors arrived</h2>
            {data.by_campaign.length === 0 ? <p className="acl-empty">No tagged visits in this period.</p> : (
              <table className="acl-table">
                <thead><tr><th>Source</th><th>Medium</th><th>Campaign</th><th>Link (content)</th><th>Views</th></tr></thead>
                <tbody>
                  {data.by_campaign.map((r, i) => (
                    <tr key={i}>
                      <td>{r.utm_source || '—'}</td><td>{r.utm_medium || '—'}</td>
                      <td>{r.utm_campaign || '—'}</td><td>{r.utm_content || '—'}</td><td>{r.views}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <p className="acl-muted" style={{ fontSize: 12, marginTop: 12 }}>
            {data.bots} bot view{data.bots === 1 ? '' : 's'} left out. Location and network come from the IP address
            (city-level, often the provider&apos;s city); the address itself is never stored.
            A new visitor = first visit ever falls in this period. A bounce = left within 10 s without clicking.
            Conversion = views with a walkthrough click. IP geolocation by DB-IP (db-ip.com).
          </p>
        </div>
      )}
    </>
  );
}

function utmContent(href: string): string {
  try { return new URL(href).searchParams.get('utm_content') || '—'; } catch { return '—'; }
}

function Bar({ v, max }: { v: number; max: number }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 90 }}>
      <div style={{ height: 8, borderRadius: 4, background: INK, width: `${(v / max) * 60}px`, minWidth: v ? 2 : 0 }} />
      <span>{v}</span>
    </div>
  );
}

function Breakdown({ title, rows, k, v }: { title: string; rows: Row[]; k: string; v: string }) {
  const max = Math.max(1, ...rows.map((r) => Number(r[v]) || 0));
  return (
    <div className="app-card" style={{ padding: 16 }}>
      <h2 className="acl-section-title">{title}</h2>
      {rows.length === 0 ? <p className="acl-empty">—</p> : (
        <table className="acl-table">
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}><td>{String(r[k] || '(unknown)')}</td><td style={{ width: 130 }}><Bar v={Number(r[v]) || 0} max={max} /></td></tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function ScrollCard({ reached, views }: { reached: Record<string, number>; views: number }) {
  return (
    <div className="app-card" style={{ padding: 16 }}>
      <h2 className="acl-section-title">How far down they read</h2>
      <table className="acl-table">
        <tbody>
          {['25', '50', '75', '100'].map((k) => {
            const n = reached[k] || 0;
            const pc = views ? Math.round((n / views) * 100) : 0;
            return (
              <tr key={k}>
                <td style={{ width: 90 }}>{k === '100' ? 'The end' : `${k}%`}</td>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ height: 8, borderRadius: 4, background: INK, width: `${pc}%`, minWidth: n ? 2 : 0 }} />
                    <span>{pc}%</span>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function HourCard({ rows }: { rows: Row[] }) {
  const max = Math.max(1, ...rows.map((r) => Number(r.views) || 0));
  return (
    <div className="app-card" style={{ padding: 16 }}>
      <h2 className="acl-section-title">Hour of day (UTC)</h2>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: 90 }}>
        {rows.map((r) => (
          <div key={String(r.hour)} title={`${r.hour}:00 UTC — ${r.views} views`}
            style={{ flex: 1, background: INK, opacity: Number(r.views) ? 0.85 : 0.15, borderRadius: 2,
              height: `${Math.max(3, (Number(r.views) / max) * 100)}%` }} />
        ))}
      </div>
      <div className="acl-muted" style={{ fontSize: 11, display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
        <span>0</span><span>6</span><span>12</span><span>18</span><span>23</span>
      </div>
    </div>
  );
}
