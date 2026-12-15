'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import OrcanosLogo from './OrcanosLogo';
import ReleaseNotesModal from './ReleaseNotesModal';
import { TRACE_DB_LABELS, type TraceEnvSummary } from '@/lib/trace-env-key';
import {
  ACCESS_LABELS,
  SCREEN_ACCESS,
  can,
  type ConsoleAccess,
  type ConsoleScreen,
} from '@/lib/console-access-key';
import { AccessProvider } from './AccessContext';

/** Nav order. Who sees an item: `SCREEN_ACCESS` (1.19.0). */
const NAV: readonly [ConsoleScreen, string, string][] = [
  ['accounts', '/accounts', 'Accounts'],
  ['staff', '/staff', 'Staff'],
  ['credits', '/credits', 'Credits'],
  ['environment', '/environment', 'Environment'],
  ['presentations', '/presentations', 'Presentations'],
  ['website', '/website', 'Website'],
  ['usage', '/usage', 'Usage'],
  ['security', '/security', 'Security'],
  ['notices', '/notices', 'Notices'],
  ['audit', '/audit', 'Audit log'],
  ['disaster-recovery', '/disaster-recovery', 'Disaster recovery'],
  ['iso27001', '/iso27001', 'ISO 27001 audit'],
  ['handbook', '/handbook', 'Handbook'],
];

/**
 * The standing chrome. In QMS the Accounts panel was a modal launched from the
 * chat sidebar; here it is a page in its own console, because this app is meant
 * to grow into the home for cost, users and AI setup as those move across.
 * New sections get a nav item — see CLAUDE.md "Adding a section".
 *
 * On narrow viewports the sidebar becomes an off-canvas drawer, opened by the
 * hamburger in the top bar. The drawer is CSS-driven — the same markup, styled
 * differently under `@media (max-width: 860px)` — so nothing about the desktop
 * layout changes.
 */
export default function AppShell({
  children,
  active,
  userEmail,
  version,
  access,
}: {
  children: React.ReactNode;
  active: ConsoleScreen;
  userEmail: string;
  /** From `appVersion()`, read server-side — see `lib/version.ts`. */
  version: string;
  /**
   * The caller's console access. Decides which nav items show (`SCREEN_ACCESS`) and is handed to
   * the page through `AccessProvider`, so `useCan('change')` hides buttons a route would refuse.
   */
  access: ConsoleAccess;
}) {
  const isAdmin = access === 'admin';
  const router = useRouter();
  const pathname = usePathname();
  const [showNotes, setShowNotes] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [env, setEnv] = useState<TraceEnvSummary | null>(null);

  // Which traceability environment every trace call goes to (Fly / AWS Staging / AWS Production).
  // Shown on every page so nobody edits licences in staging believing it is production.
  useEffect(() => {
    let alive = true;
    const read = () =>
      fetch('/api/settings/trace-environment?summary=1', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => alive && setEnv(d))
        .catch(() => {});
    read();
    window.addEventListener('trace-env-changed', read);
    return () => {
      alive = false;
      window.removeEventListener('trace-env-changed', read);
    };
  }, []);

  // A nav click on mobile navigates, but React doesn't unmount the shell —
  // close the drawer manually when the URL changes so the user actually sees
  // the page they picked.
  useEffect(() => {
    setNavOpen(false);
  }, [pathname]);

  // Body scroll lock while the drawer covers the screen. Without it, dragging
  // on the drawer scrolls the page underneath.
  useEffect(() => {
    if (!navOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [navOpen]);

  async function signOut() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.replace('/login');
    router.refresh();
  }

  return (
    <div className={`app-shell ${navOpen ? 'app-shell--nav-open' : ''}`}>
      {/* Top bar only appears on mobile (display:none on desktop). Carries the
          hamburger and a compact brand so the user still knows where they are
          with the sidebar hidden. */}
      <header className="app-topbar">
        <button
          className="app-hamburger"
          onClick={() => setNavOpen((v) => !v)}
          aria-label={navOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={navOpen}
        >
          <span />
          <span />
          <span />
        </button>
        <div className="app-topbar-brand">
          <OrcanosLogo />
          <span>Orcanos Platform</span>
        </div>
      </header>

      {/* Tap-outside scrim to dismiss the drawer. Only shown while open. */}
      {navOpen && (
        <button
          type="button"
          className="app-scrim"
          aria-label="Close menu"
          onClick={() => setNavOpen(false)}
        />
      )}

      <aside className="app-sidebar">
        <div className="app-brand-row">
          <OrcanosLogo />
          <div>
            <p className="app-brand">Orcanos Platform</p>
            <p className="app-brand-sub">Console</p>
          </div>
        </div>

        <nav className="app-nav">
          {NAV.filter(([screen]) => can(access, SCREEN_ACCESS[screen])).map(([screen, href, label]) => (
            <Link
              key={screen}
              href={href}
              className={`app-nav-item ${active === screen ? 'app-nav-item--active' : ''}`}
            >
              {label}
            </Link>
          ))}
        </nav>

        <div className="app-sidebar-footer">
          {env && (() => {
            const inner = (
              <>
                <span className="env-banner-k">Traceability</span>
                <span>{env.label.replace(/\s*\+.*$/, '')}</span>
                <span className="env-banner-db">{TRACE_DB_LABELS[env.db]}</span>
              </>
            );
            const cls = `env-banner ${env.production ? '' : 'env-banner--warn'}`;
            // Only an Admin can change the environment, so only for them is it a link.
            return isAdmin ? (
              <Link href="/environment" className={cls}
                    title="Traceability environment this console reads and writes — click to change">
                {inner}
              </Link>
            ) : (
              <div className={cls} title="Traceability environment this console reads and writes">{inner}</div>
            );
          })()}
          <div className="app-user">
            {userEmail}
            {!isAdmin && <div className="app-user-access">Access: {ACCESS_LABELS[access]}</div>}
          </div>
          <button className="app-nav-item" onClick={signOut}>
            Sign out
          </button>
          {/* Which build is actually in front of you — the first question in
              any "is my change live?" conversation. Clicking it says what
              changed. */}
          <button
            className="app-version"
            onClick={() => setShowNotes(true)}
            title="What's new in this release"
          >
            v{version}
          </button>
        </div>
      </aside>

      <main className="app-main"><AccessProvider value={access}>{children}</AccessProvider></main>

      {showNotes && <ReleaseNotesModal onClose={() => setShowNotes(false)} />}
    </div>
  );
}
