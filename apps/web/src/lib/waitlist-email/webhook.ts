import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Resend signs webhooks the Svix way: HMAC-SHA256 over
 * `${svix-id}.${svix-timestamp}.${rawBody}` with the base64 key behind the
 * `whsec_` prefix; `svix-signature` lists `v1,<base64>` candidates. Requests
 * older or newer than five minutes are rejected (replay protection).
 */
const TOLERANCE_S = 5 * 60;

export function verifyResendSignature(
  input: { id: string | null; timestamp: string | null; signature: string | null; body: string },
  secret: string,
  nowMs = Date.now(),
): boolean {
  const { id, timestamp, signature, body } = input;
  if (!id || !timestamp || !signature || !secret.startsWith('whsec_')) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(nowMs / 1000 - ts) > TOLERANCE_S) return false;
  const key = Buffer.from(secret.slice('whsec_'.length), 'base64');
  const expected = createHmac('sha256', key).update(`${id}.${timestamp}.${body}`).digest();
  return signature.split(' ').some((candidate) => {
    const [version, value] = candidate.split(',');
    if (version !== 'v1' || !value) return false;
    const given = Buffer.from(value, 'base64');
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}

/** The only provider events that change our status. Everything else is ignored. */
export function statusFromEvent(
  type: unknown,
):
  { status: 'Delivered'; field: 'deliveredAt' } | { status: 'Bounced'; field: 'bouncedAt' } | null {
  if (type === 'email.delivered') return { status: 'Delivered', field: 'deliveredAt' };
  if (type === 'email.bounced') return { status: 'Bounced', field: 'bouncedAt' };
  return null;
}
