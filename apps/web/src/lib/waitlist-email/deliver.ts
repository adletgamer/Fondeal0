import { prisma } from '@fondealo/database';
import type { WaitlistLocale } from '../waitlist';
import { welcomeEmail } from './template';

/**
 * Welcome-email outbox worker. Rules:
 * - A row is claimed (lease + attempt counter) before sending, so two workers
 *   never send it at the same time.
 * - Every attempt uses the same provider idempotency key, so a send that
 *   succeeded but was not recorded is never duplicated (Resend keeps keys 24 h;
 *   the whole retry schedule fits inside that window).
 * - `Sent` only means the provider accepted it. `Delivered` and `Bounced` come
 *   from the provider webhook. Nothing here verifies the address.
 * - Logs never contain addresses, names or keys.
 */

/** Waits after the 1st, 2nd… failed attempt. Total ≈ 14.6 h, under 24 h. */
export const RETRY_DELAYS_MS = [60_000, 5 * 60_000, 30 * 60_000, 2 * 3_600_000, 12 * 3_600_000];
export const MAX_ATTEMPTS = RETRY_DELAYS_MS.length + 1;
const LEASE_MS = 60_000;
const TIMEOUT_MS = 10_000;

export interface OutgoingEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
  idempotencyKey: string;
}

export type SendOutcome =
  { ok: true; providerMessageId: string } | { ok: false; retryable: boolean; reason: string };

export type Sender = (email: OutgoingEmail) => Promise<SendOutcome>;

export function senderConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return !!(env.WAITLIST_RESEND_API_KEY && env.WAITLIST_EMAIL_FROM);
}

/** Resend over HTTPS. Retryable: network, timeout, 429, 5xx. Others are final. */
export function resendSender(fetchImpl: typeof fetch = fetch): Sender {
  return async (email) => {
    const key = process.env.WAITLIST_RESEND_API_KEY;
    const from = process.env.WAITLIST_EMAIL_FROM;
    const replyTo = process.env.WAITLIST_EMAIL_REPLY_TO;
    // Not configured yet: keep the row pending so it goes out once it is.
    if (!key || !from) return { ok: false, retryable: true, reason: 'not-configured' };
    let response: Response;
    try {
      response = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': email.idempotencyKey,
        },
        body: JSON.stringify({
          from,
          to: [email.to],
          subject: email.subject,
          html: email.html,
          text: email.text,
          ...(replyTo ? { reply_to: replyTo } : {}),
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      const timeout = error instanceof Error && error.name === 'TimeoutError';
      return { ok: false, retryable: true, reason: timeout ? 'timeout' : 'network' };
    }
    if (response.ok) {
      const body = (await response.json().catch(() => null)) as { id?: unknown } | null;
      if (typeof body?.id === 'string') return { ok: true, providerMessageId: body.id };
      return { ok: false, retryable: true, reason: 'no-id' };
    }
    const retryable = response.status === 429 || response.status >= 500;
    return { ok: false, retryable, reason: `http-${response.status}` };
  };
}

type Db = Pick<typeof prisma, 'waitlistEmail'>;

export interface DeliverDeps {
  db?: Db;
  send?: Sender;
  now?: () => Date;
}

export type DeliverResult = 'sent' | 'retry' | 'failed' | 'skipped';

/** Sends one outbox row if it is due and unclaimed. Safe to call repeatedly. */
export async function deliverWelcomeEmail(
  emailId: string,
  { db = prisma, send = resendSender(), now = () => new Date() }: DeliverDeps = {},
): Promise<DeliverResult> {
  const at = now();
  const claimed = await db.waitlistEmail.updateMany({
    where: {
      id: emailId,
      status: 'Pending',
      nextAttemptAt: { lte: at },
      OR: [{ lockedUntil: null }, { lockedUntil: { lt: at } }],
    },
    data: { lockedUntil: new Date(at.getTime() + LEASE_MS), attempts: { increment: 1 } },
  });
  if (claimed.count !== 1) return 'skipped';

  const row = await db.waitlistEmail.findUnique({
    where: { id: emailId },
    include: {
      entry: { select: { email: true, fullName: true, locale: true, unsubscribedAt: true } },
    },
  });
  if (!row) return 'skipped';

  const finish = (data: Record<string, unknown>) =>
    db.waitlistEmail.update({ where: { id: emailId }, data: { lockedUntil: null, ...data } });

  if (!row.entry.fullName || row.entry.unsubscribedAt) {
    await finish({ status: 'Failed', nextAttemptAt: null, lastError: 'not-eligible' });
    return 'failed';
  }

  const locale: WaitlistLocale = row.entry.locale === 'en' ? 'en' : 'es';
  const message = welcomeEmail(row.entry.fullName, locale);
  const outcome = await send({
    to: row.entry.email,
    ...message,
    idempotencyKey: `waitlist-welcome/${row.id}`,
  });

  if (outcome.ok) {
    await finish({
      status: 'Sent',
      providerMessageId: outcome.providerMessageId,
      sentAt: at,
      nextAttemptAt: null,
      lastError: null,
    });
    return 'sent';
  }
  if (outcome.retryable && row.attempts < MAX_ATTEMPTS) {
    const delay = RETRY_DELAYS_MS[row.attempts - 1] ?? RETRY_DELAYS_MS.at(-1)!;
    await finish({
      status: 'Pending',
      nextAttemptAt: new Date(at.getTime() + delay),
      lastError: outcome.reason,
    });
    return 'retry';
  }
  await finish({ status: 'Failed', nextAttemptAt: null, lastError: outcome.reason });
  return 'failed';
}

/** For the cron: sends every due row, oldest first, a bounded batch per run. */
export async function processDueWelcomeEmails(
  limit = 20,
  deps: DeliverDeps = {},
): Promise<Record<DeliverResult, number>> {
  const db = deps.db ?? prisma;
  const at = (deps.now ?? (() => new Date()))();
  const due = await db.waitlistEmail.findMany({
    where: {
      status: 'Pending',
      nextAttemptAt: { lte: at },
      OR: [{ lockedUntil: null }, { lockedUntil: { lt: at } }],
    },
    select: { id: true },
    orderBy: { createdAt: 'asc' },
    take: limit,
  });
  const counts: Record<DeliverResult, number> = { sent: 0, retry: 0, failed: 0, skipped: 0 };
  for (const { id } of due) counts[await deliverWelcomeEmail(id, deps)]++;
  return counts;
}
