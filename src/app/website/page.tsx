import { requireConsolePage } from '@/lib/session';
import AppShell from '@/components/AppShell';
import { appVersion } from '@/lib/version';
import WebsiteClient from '@/components/WebsiteClient';

export const dynamic = 'force-dynamic';

export default async function WebsitePage() {
  // Who may open it: SCREEN_ACCESS in lib/console-access-key.ts (1.19.0).
  const { user, access } = await requireConsolePage('website');

  return (
    <AppShell active="website" userEmail={user.email} version={appVersion()} access={access}>
      <WebsiteClient />
    </AppShell>
  );
}
