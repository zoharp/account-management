import { requireConsolePage } from '@/lib/session';
import AppShell from '@/components/AppShell';
import { appVersion } from '@/lib/version';
import PresentationsClient from '@/components/PresentationsClient';

export const dynamic = 'force-dynamic';

export default async function PresentationsPage() {
  // Who may open it: SCREEN_ACCESS in lib/console-access-key.ts (1.19.0).
  const { user, access } = await requireConsolePage('presentations');

  return (
    <AppShell active="presentations" userEmail={user.email} version={appVersion()} access={access}>
      <PresentationsClient />
    </AppShell>
  );
}
