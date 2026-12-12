import { redirect } from 'next/navigation';
import { getCurrentUser, isConsoleAdmin } from '@/lib/session';
import AppShell from '@/components/AppShell';
import { appVersion } from '@/lib/version';
import SecurityClient from '@/components/SecurityClient';

export const dynamic = 'force-dynamic';

export default async function SecurityPage() {
  const user = await getCurrentUser();
  // Full access (Orcanos admin) only — like Usage.
  if (!(await isConsoleAdmin(user))) redirect(user ? '/accounts' : '/login');

  return (
    <AppShell active="security" userEmail={user!.email} version={appVersion()}>
      <SecurityClient />
    </AppShell>
  );
}
