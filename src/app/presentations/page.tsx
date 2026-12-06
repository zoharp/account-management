import { redirect } from 'next/navigation';
import { getCurrentUser, isPlatformStaff } from '@/lib/session';
import AppShell from '@/components/AppShell';
import { appVersion } from '@/lib/version';
import PresentationsClient from '@/components/PresentationsClient';

export const dynamic = 'force-dynamic';

export default async function PresentationsPage() {
  const user = await getCurrentUser();
  // Admin only. Limited staff (1.15.0) have only Accounts.
  if (!isPlatformStaff(user)) redirect(user ? '/accounts' : '/login');

  return (
    <AppShell active="presentations" userEmail={user!.email} version={appVersion()}>
      <PresentationsClient />
    </AppShell>
  );
}
