import { requireConsolePage } from '@/lib/session';
import AppShell from '@/components/AppShell';
import { appVersion } from '@/lib/version';
import UsageClient from '@/components/UsageClient';

export const dynamic = 'force-dynamic';

export default async function UsagePage() {
  // Who may open it: SCREEN_ACCESS in lib/console-access-key.ts (1.19.0).
  const { user, access } = await requireConsolePage('usage');

  return (
    <AppShell active="usage" userEmail={user.email} version={appVersion()} access={access}>
      <UsageClient />
    </AppShell>
  );
}
