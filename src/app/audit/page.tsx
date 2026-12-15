import { requireConsolePage } from '@/lib/session';
import AppShell from '@/components/AppShell';
import { appVersion } from '@/lib/version';
import AuditClient from '@/components/AuditClient';

export const dynamic = 'force-dynamic';

export default async function AuditPage() {
  // Who may open it: SCREEN_ACCESS in lib/console-access-key.ts (1.19.0).
  const { user, access } = await requireConsolePage('audit');

  return (
    <AppShell active="audit" userEmail={user.email} version={appVersion()} access={access}>
      <AuditClient />
    </AppShell>
  );
}
