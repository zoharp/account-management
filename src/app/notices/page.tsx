import { redirect } from 'next/navigation';
import { getCurrentUser, isConsoleAdmin } from '@/lib/session';
import AppShell from '@/components/AppShell';
import { appVersion } from '@/lib/version';
import NoticesClient from '@/components/NoticesClient';

export const dynamic = 'force-dynamic';

export default async function NoticesPage() {
  const user = await getCurrentUser();
  if (!(await isConsoleAdmin(user))) redirect(user ? '/accounts' : '/login');

  return (
    <AppShell active="notices" userEmail={user!.email} version={appVersion()}>
      <NoticesClient />
    </AppShell>
  );
}
