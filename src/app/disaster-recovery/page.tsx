import { requireConsolePage } from '@/lib/session';
import AppShell from '@/components/AppShell';
import { appVersion } from '@/lib/version';
import BackupsClient from '@/components/BackupsClient';

export const dynamic = 'force-dynamic';

export default async function DisasterRecoveryPage() {
  // Who may open it: SCREEN_ACCESS in lib/console-access-key.ts (1.19.0).
  const { user, access } = await requireConsolePage('disaster-recovery');

  return (
    <AppShell active="disaster-recovery" userEmail={user.email} version={appVersion()} access={access}>
      <BackupsClient />
    </AppShell>
  );
}
