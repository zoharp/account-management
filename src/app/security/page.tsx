import { requireConsolePage } from '@/lib/session';
import AppShell from '@/components/AppShell';
import { appVersion } from '@/lib/version';
import SecurityClient from '@/components/SecurityClient';

export const dynamic = 'force-dynamic';

export default async function SecurityPage() {
  // Who may open it: SCREEN_ACCESS in lib/console-access-key.ts (1.19.0).
  const { user, access } = await requireConsolePage('security');

  return (
    <AppShell active="security" userEmail={user.email} version={appVersion()} access={access}>
      <SecurityClient />
    </AppShell>
  );
}
