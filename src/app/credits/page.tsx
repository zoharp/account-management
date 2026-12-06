import { redirect } from 'next/navigation';
import { getCurrentUser, isConsoleAdmin } from '@/lib/session';
import AppShell from '@/components/AppShell';
import { appVersion } from '@/lib/version';
import CreditsClient from '@/components/CreditsClient';

export const dynamic = 'force-dynamic';

export default async function CreditsPage() {
  const user = await getCurrentUser();
  // Full access (Orcanos admin) only. Limited staff (1.15.0) have only Accounts.
  if (!(await isConsoleAdmin(user))) redirect(user ? '/accounts' : '/login');

  return (
    <AppShell active="credits" userEmail={user!.email} version={appVersion()}>
      <CreditsClient />
    </AppShell>
  );
}
