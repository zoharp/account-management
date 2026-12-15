import { requireConsolePage } from '@/lib/session';
import AppShell from '@/components/AppShell';
import { appVersion } from '@/lib/version';
import EnvironmentClient from '@/components/EnvironmentClient';

export const dynamic = 'force-dynamic';

export default async function EnvironmentPage() {
  // Who may open it: SCREEN_ACCESS in lib/console-access-key.ts (1.19.0).
  const { user, access } = await requireConsolePage('environment');

  return (
    <AppShell active="environment" userEmail={user.email} version={appVersion()} access={access}>
      <EnvironmentClient />
    </AppShell>
  );
}
