import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';

export function activationRateKey(request: Request): string {
  // Vercel replaces X-Forwarded-For at its edge. Never trust a caller-supplied
  // forwarded header in local development or another hosting environment.
  if (process.env.VERCEL !== '1') return 'fdo:activation:local';
  const address = request.headers.get('x-forwarded-for')?.trim() ?? '';
  if (!isIP(address)) return 'fdo:activation:unknown';
  const secret = process.env.ADMIN_AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error('Admin authentication is not configured');
  const digest = createHmac('sha256', secret).update(address).digest('hex');
  return `fdo:activation:ip:${digest}`;
}
