import { activationRateKey } from '@/lib/auth/activation-rate-key';
import { activateInvitation } from '@/lib/auth/invitations';
import { AdminRateLimitExceeded, consumeAdminRateLimit } from '@/lib/auth/security-rate-limit';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<Response> {
  const origin = process.env.ADMIN_AUTH_URL ? new URL(process.env.ADMIN_AUTH_URL).origin : null;
  if (!origin || request.headers.get('origin') !== origin) {
    return Response.json({ error: 'Invalid request' }, { status: 403 });
  }
  let body: { token?: unknown; password?: unknown };
  try {
    if (Number(request.headers.get('content-length') ?? 0) > 2048) {
      return Response.json({ error: 'Invalid request' }, { status: 413 });
    }
    const raw = await request.text();
    if (raw.length > 2048) return Response.json({ error: 'Invalid request' }, { status: 413 });
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: 'Invalid request' }, { status: 400 });
  }
  if (typeof body.token !== 'string' || typeof body.password !== 'string') {
    return Response.json({ error: 'Invalid request' }, { status: 400 });
  }
  try {
    await consumeAdminRateLimit('fdo:activation:global', 100, 60_000);
    await consumeAdminRateLimit(activationRateKey(request), 5, 60_000);
    const activated = await activateInvitation(body.token, body.password);
    return Response.json(
      activated
        ? { status: 'Activated; set up TOTP before accessing Admin' }
        : { error: 'Invalid request' },
      { status: activated ? 200 : 400 },
    );
  } catch (error) {
    if (error instanceof AdminRateLimitExceeded) {
      return Response.json(
        { error: 'Try again later' },
        { status: 429, headers: { 'Retry-After': '60' } },
      );
    }
    return Response.json({ error: 'Activation unavailable' }, { status: 503 });
  }
}
