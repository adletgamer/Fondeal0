'use server';

import { revalidatePath } from 'next/cache';
import { prisma, Prisma } from '@fondealo/database';
import { requireStaff } from '../auth/staff';
import { AdminRateLimitExceeded, consumeAdminRateLimit } from '../auth/security-rate-limit';
import { decisionWriterEnabled } from '../env';
import {
  WRITER_MESSAGES,
  isIdempotencyKey,
  parseDecisionRequest,
  recordKybDecision,
  writerErrorMessage,
  type WriteResult,
} from './decision-writer';

/**
 * Records a reviewer's decision on a KYB case. Off unless
 * `decisionWriterEnabled()` (isolated databases only); the page shows the
 * practice mode otherwise, and this action refuses on its own as well.
 */
export async function submitKybDecision(
  caseId: unknown,
  request: unknown,
  idempotencyKey: unknown,
): Promise<WriteResult> {
  const staff = await requireStaff('case.read');
  if (!decisionWriterEnabled() || staff.preview)
    return {
      ok: false,
      errors: ['En este entorno las decisiones no se guardan (modo de práctica).'],
    };
  const parsed = parseDecisionRequest(request);
  if (
    typeof caseId !== 'string' ||
    caseId.length > 64 ||
    !parsed ||
    !isIdempotencyKey(idempotencyKey)
  )
    return { ok: false, errors: [WRITER_MESSAGES.invalid] };

  try {
    await consumeAdminRateLimit(`fdo:kyb:decision:${staff.id}`, 30, 60_000);
  } catch (error) {
    return {
      ok: false,
      errors: [
        error instanceof AdminRateLimitExceeded
          ? 'Demasiadas decisiones seguidas. Espera un minuto.'
          : WRITER_MESSAGES.unavailable,
      ],
    };
  }

  let result: WriteResult;
  try {
    result = await prisma.$transaction(
      (tx) =>
        recordKybDecision({
          tx,
          staffId: staff.id,
          submissionId: caseId,
          request: parsed,
          idempotencyKey,
          now: new Date(),
        }),
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (error) {
    console.error('[submitKybDecision] refused:', error instanceof Error ? error.name : 'unknown');
    return { ok: false, errors: [writerErrorMessage(error)] };
  }

  if (result.ok) {
    revalidatePath(`/cases/${caseId}`);
    revalidatePath('/');
    revalidatePath('/audit');
  }
  return result;
}
