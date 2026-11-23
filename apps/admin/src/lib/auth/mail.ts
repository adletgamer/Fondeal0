import { createHash } from 'node:crypto';

const RETRY_DELAYS_MS = [500, 1500];

/**
 * Only a configured, server-side delivery channel may send recovery or
 * invitation links. Resend guidance: an idempotency key per message (so a
 * retried link is sent once), retries only on network errors, 429 and 5xx.
 */
export async function sendAdminMail(
  to: string,
  subject: string,
  url: string,
  wait: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<void> {
  const key = process.env.ADMIN_RESEND_API_KEY;
  const from = process.env.ADMIN_AUTH_FROM_EMAIL;
  if (!key || !from) throw new Error('Admin mail delivery is not configured');

  // Derived from the link itself: the same link is never delivered twice.
  const idempotencyKey = `fdo-admin-${createHash('sha256').update(`${to}\n${url}`).digest('hex').slice(0, 48)}`;
  let lastStatus = 'network';
  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    if (attempt > 0) await wait(RETRY_DELAYS_MS[attempt - 1]!);
    let response: Response;
    try {
      response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({ from, to: [to], subject, text: `${subject}\n\n${url}` }),
      });
    } catch {
      lastStatus = 'network';
      continue;
    }
    if (response.ok) return;
    lastStatus = String(response.status);
    // Other 4xx (bad key, unverified sender) will not fix themselves.
    if (response.status !== 429 && response.status < 500) break;
  }
  // The status helps the operator diagnose (401/403 key, 422 sender); no secrets.
  throw new Error(`Admin mail delivery failed (HTTP ${lastStatus})`);
}
