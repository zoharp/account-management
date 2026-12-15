import { requireConsolePage } from '@/lib/session';
import AppShell from '@/components/AppShell';
import { appVersion } from '@/lib/version';
import Iso27001Client from '@/components/Iso27001Client';

export const dynamic = 'force-dynamic';

export default async function Iso27001Page() {
  // Who may open it: SCREEN_ACCESS in lib/console-access-key.ts (1.19.0).
  const { user, access } = await requireConsolePage('iso27001');

  return (
    <AppShell active="iso27001" userEmail={user.email} version={appVersion()} access={access}>
      <Iso27001Client />
    </AppShell>
  );
}
