import { requireConsolePage } from '@/lib/session';
import AppShell from '@/components/AppShell';
import { appVersion } from '@/lib/version';
import CreditsClient from '@/components/CreditsClient';

export const dynamic = 'force-dynamic';

export default async function CreditsPage() {
  // Who may open it: SCREEN_ACCESS in lib/console-access-key.ts (1.19.0).
  const { user, access } = await requireConsolePage('credits');

  return (
    <AppShell active="credits" userEmail={user.email} version={appVersion()} access={access}>
      <CreditsClient />
    </AppShell>
  );
}
