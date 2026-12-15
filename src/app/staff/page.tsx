import { requireConsolePage } from '@/lib/session';
import AppShell from '@/components/AppShell';
import { appVersion } from '@/lib/version';
import StaffClient from '@/components/StaffClient';

export const dynamic = 'force-dynamic';

export default async function StaffPage() {
  // Who may open it: SCREEN_ACCESS in lib/console-access-key.ts (1.19.0).
  const { user, access } = await requireConsolePage('staff');

  return (
    <AppShell active="staff" userEmail={user.email} version={appVersion()} access={access}>
      <StaffClient />
    </AppShell>
  );
}
