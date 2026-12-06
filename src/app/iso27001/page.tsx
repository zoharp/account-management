import { redirect } from 'next/navigation';
import { getCurrentUser, isConsoleAdmin } from '@/lib/session';
import AppShell from '@/components/AppShell';
import { appVersion } from '@/lib/version';
import Iso27001Client from '@/components/Iso27001Client';

export const dynamic = 'force-dynamic';

export default async function Iso27001Page() {
  const user = await getCurrentUser();
  // Full access (Orcanos admin) only. Limited staff (1.15.0) have only Accounts.
  if (!(await isConsoleAdmin(user))) redirect(user ? '/accounts' : '/login');

  return (
    <AppShell active="iso27001" userEmail={user!.email} version={appVersion()}>
      <Iso27001Client />
    </AppShell>
  );
}
