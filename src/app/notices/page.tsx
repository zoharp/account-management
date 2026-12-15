import { requireConsolePage } from '@/lib/session';
import AppShell from '@/components/AppShell';
import { appVersion } from '@/lib/version';
import NoticesClient from '@/components/NoticesClient';

export const dynamic = 'force-dynamic';

export default async function NoticesPage() {
  // Who may open it: SCREEN_ACCESS in lib/console-access-key.ts (1.19.0).
  const { user, access } = await requireConsolePage('notices');

  return (
    <AppShell active="notices" userEmail={user.email} version={appVersion()} access={access}>
      <NoticesClient />
    </AppShell>
  );
}
