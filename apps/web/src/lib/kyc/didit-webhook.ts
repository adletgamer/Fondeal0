import { prisma } from '@fondealo/database';
import type { NormalizedCheck } from '@/lib/providers/kyb-server';
import {
  DIDIT_PROVIDER_ID,
  normalizeDiditEvent,
  verifyDiditSignature,
  type DiditConfig,
} from '@/lib/providers/didit';

/** Didit retries 5xx/404/timeouts twice; 2xx and other 4xx are final. */
export interface WebhookOutcome {
  status: number;
  body: Record<string, unknown>;
}

export type RecordResult = 'created' | 'duplicate' | 'unknown-session';

export interface DiditCheckRepository {
  record(input: {
    submissionId: string;
    sessionId: string;
    eventId: string;
    check: NormalizedCheck;
  }): Promise<RecordResult>;
}

const MAX_BODY = 512 * 1024;

/**
 * Verifies, normalizes and stores one Didit event. Storage is idempotent on
 * Didit's `event_id`, so a retried or duplicated delivery is acknowledged
 * without a second row. A provider result never changes `KybSubmission.status`.
 */
export async function handleDiditWebhook(input: {
  rawBody: string;
  headers: Headers;
  config: DiditConfig | null;
  repo: DiditCheckRepository;
  nowSeconds?: number;
}): Promise<WebhookOutcome> {
  const { rawBody, headers, config, repo } = input;
  if (!config) return { status: 503, body: { error: 'Not configured' } };
  if (rawBody.length > MAX_BODY) return { status: 413, body: { error: 'Too large' } };
  if (!verifyDiditSignature(rawBody, headers, config.webhookSecret, input.nowSeconds)) {
    return { status: 401, body: { error: 'Invalid signature' } };
  }

  const event = normalizeDiditEvent(JSON.parse(rawBody), config);
  if (event.kind === 'ignore') return { status: 200, body: { ignored: event.reason } };

  try {
    const result = await repo.record({
      submissionId: event.submissionId,
      sessionId: event.sessionId,
      eventId: event.eventId,
      check: event.check,
    });
    if (result === 'unknown-session') return { status: 200, body: { ignored: 'UNKNOWN_SESSION' } };
    return { status: 200, body: { ok: true, duplicate: result === 'duplicate' } };
  } catch (error) {
    console.error('[didit-webhook] storage unavailable', {
      code: (error as { code?: string } | null)?.code ?? 'UNKNOWN',
    });
    // 503 makes Didit retry; nothing was stored, so nothing was approved.
    return { status: 503, body: { error: 'Temporarily unavailable' } };
  }
}

/**
 * Stores the check only for a session Fondealo started for that submission
 * (`ProviderSessionStarted`), so a valid signature cannot attach evidence to
 * an arbitrary case through `vendor_data`.
 */
export const prismaDiditRepository: DiditCheckRepository = {
  async record({ submissionId, sessionId, eventId, check }) {
    try {
      return await prisma.$transaction(async (tx) => {
        const started = await tx.verificationAuditEvent.findFirst({
          where: {
            kybSubmissionId: submissionId,
            action: 'ProviderSessionStarted',
            metadata: { path: ['sessionId'], equals: sessionId },
          },
          select: { businessId: true },
        });
        if (!started) return 'unknown-session' as const;
        await tx.providerCheck.create({
          select: { id: true },
          data: {
            businessId: started.businessId,
            kybSubmissionId: submissionId,
            idempotencyKey: `${DIDIT_PROVIDER_ID}:${eventId}`,
            providerId: check.providerId,
            sourceType: check.sourceType,
            checkType: check.checkType,
            result: check.result,
            checkedAt: check.checkedAt,
            expiresAt: check.expiresAt,
            reasonCodes: check.reasonCodes,
            failureCode: check.failureCode,
            retryable: check.retryable,
          },
        });
        await tx.verificationAuditEvent.create({
          data: {
            businessId: started.businessId,
            kybSubmissionId: submissionId,
            actorPrivyUserId: `provider:${DIDIT_PROVIDER_ID}`,
            action: 'ProviderResultReceived',
            metadata: { provider: DIDIT_PROVIDER_ID, sessionId, result: check.result },
          },
        });
        return 'created' as const;
      });
    } catch (error) {
      if ((error as { code?: string } | null)?.code === 'P2002') return 'duplicate';
      throw error;
    }
  },
};
