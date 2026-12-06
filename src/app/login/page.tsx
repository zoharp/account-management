import { redirect } from 'next/navigation';
import { getConsoleUser } from '@/lib/session';
import LoginClient from '@/components/LoginClient';

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  if (await getConsoleUser()) redirect('/accounts');
  return <LoginClient />;
}
