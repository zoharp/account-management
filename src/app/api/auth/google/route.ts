/**
 * POST /api/auth/google — exchange a Google authorization code for a session.
 *
 * Ports `handle_google_oauth` (backend/oauth_handlers.py) + `POST /auth/google`
 * (backend/api.py). The client_id and client_secret come from the console's own
 * master `platform_settings` row `console_auth` (1.18.0, `lib/console-auth.ts`) —
 * not from any tenant's `auth_methods` row. The redirect URI
 * `<origin>/auth/callback` must be on that Google client's authorised redirect URIs.
 *
 * The gate and the no-auto-provisioning rule live in `completeLogin`.
 */

import { appOrigin, platformEmailDomain } from '@/lib/env';
import { CONSOLE_ACCOUNT, getConsoleAuthConfig } from '@/lib/console-auth';
import { completeLogin } from '@/lib/login';
import { logSecurityEvent } from '@/lib/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';

export async function POST(req: Request) {
  const account = CONSOLE_ACCOUNT;
  const body = (await req.json().catch(() => ({}))) as { code?: string; redirect_uri?: string };
  if (!body.code) return Response.json({ detail: 'Missing: code' }, { status: 400 });

  // Must be byte-identical to the redirect_uri used in the authorize step.
  const redirectUri = body.redirect_uri || `${appOrigin(req)}/auth/callback`;

  try {
    const config = await getConsoleAuthConfig();
    if (!config?.google_enabled) throw new Error('Google sign-in is not enabled for the console');

    const tokenRes = await fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: body.code,
        client_id: config.google_client_id ?? '',
        client_secret: config.google_secret ?? '',
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
      cache: 'no-store',
    });
    if (!tokenRes.ok) {
      throw new Error(`Token exchange failed: ${(await tokenRes.text()).slice(0, 200)}`);
    }
    const accessToken = ((await tokenRes.json()) as { access_token: string }).access_token;

    const userRes = await fetch(GOOGLE_USERINFO_URL, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    });
    if (!userRes.ok) throw new Error('Could not read Google profile');
    const profile = (await userRes.json()) as {
      email: string;
      email_verified?: boolean;
      name?: string;
      /** Hosted domain — present only for a Google Workspace account. */
      hd?: string;
    };

    // The whole platform gate rests on the email domain, so the email has to be
    // one Google actually vouches for. A Google account created around a
    // third-party address carries `email_verified: false` until it is confirmed,
    // and taking that claim on trust makes the `@orcanos.com` half of the gate
    // an assertion the attacker writes.
    if (profile.email_verified !== true) {
      throw new Error('Google has not verified this email address.');
    }

    // Only an account managed by the Orcanos Google Workspace (1.18.0). `hd` is set by Google for
    // Workspace accounts only, so a consumer Google account registered on an @orcanos.com address
    // (possible for any address someone can receive mail at) is refused here, before the email
    // check in `completeLogin` — which stays as the second layer.
    const domain = platformEmailDomain().toLowerCase();
    if ((profile.hd ?? '').toLowerCase() !== domain) {
      throw new Error(`Only @${domain} Google Workspace accounts can sign in.`);
    }

    return await completeLogin(profile.email, profile.name || profile.email, 'google', account);
  } catch (e) {
    await logSecurityEvent('login_failed', {
      accountName: account,
      detail: { method: 'google', error: String(e).slice(0, 300) },
      success: false,
    });
    return Response.json({ detail: e instanceof Error ? e.message : String(e) }, { status: 401 });
  }
}
