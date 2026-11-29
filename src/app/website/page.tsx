import { redirect } from 'next/navigation';
import { getCurrentUser, isPlatformStaff } from '@/lib/session';
import AppShell from '@/components/AppShell';
import { appVersion } from '@/lib/version';
import WebsiteClient from '@/components/WebsiteClient';

export const dynamic = 'force-dynamic';

export default async function WebsitePage() {
  const user = await getCurrentUser();
  if (!isPlatformStaff(user)) redirect('/login');

  return (
    <AppShell active="website" userEmail={user!.email} version={appVersion()}>
      <WebsiteClient />
    </AppShell>
  );
}
