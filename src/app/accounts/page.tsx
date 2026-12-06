import { redirect } from 'next/navigation';
import { getConsoleUser } from '@/lib/session';
import AppShell from '@/components/AppShell';
import { appVersion } from '@/lib/version';
import AccountsClient from '@/components/AccountsClient';

export const dynamic = 'force-dynamic';

/**
 * Server-guarded page. The gate is enforced again inside every API route, so
 * this check is about not rendering a shell to someone who cannot use it —
 * the route handlers, not this, are the security boundary.
 */
export default async function AccountsPage() {
  // Any console access (1.15.0): View, Change, Create, Create + Ask Paul or Admin.
  const me = await getConsoleUser();
  if (!me) redirect('/login');

  return (
    <AppShell active="accounts" userEmail={me.user.email} version={appVersion()} access={me.access}>
      <AccountsClient access={me.access} />
    </AppShell>
  );
}
