import { redirect } from 'next/navigation';
import { getCurrentUser, isConsoleAdmin } from '@/lib/session';
import AppShell from '@/components/AppShell';
import { appVersion } from '@/lib/version';
import UsageClient from '@/components/UsageClient';

export const dynamic = 'force-dynamic';

export default async function UsagePage() {
  const user = await getCurrentUser();
  // Full access (Orcanos admin) only. Limited staff (1.15.0) have only Accounts.
  if (!(await isConsoleAdmin(user))) redirect(user ? '/accounts' : '/login');

  return (
    <AppShell active="usage" userEmail={user!.email} version={appVersion()}>
      <UsageClient />
    </AppShell>
  );
}
