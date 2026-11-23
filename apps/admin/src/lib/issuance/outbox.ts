import { randomUUID } from 'node:crypto';
import {
  prisma,
  type PassportIssuance,
  type PassportIssuanceStatus,
  type Prisma,
} from '@fondealo/database';
import { validateIssuance, type IssuanceEligibility } from './eligibility';

type Db = typeof prisma | Prisma.TransactionClient;

export async function currentEligibility(
  db: Db,
  row: Pick<PassportIssuance, 'businessId' | 'kybDecisionId' | 'underwritingDecisionId'>,
  now = new Date(),
): Promise<IssuanceEligibility> {
  const [kybDecision, underwriting] = await Promise.all([
    db.kybDecision.findFirst({
      where: { businessId: row.businessId },
      orderBy: [{ decidedAt: 'desc' }, { id: 'desc' }],
    }),
    db.underwritingDecision.findFirst({
      where: { businessId: row.businessId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    }),
  ]);
  if (
    !kybDecision ||
    kybDecision.id !== row.kybDecisionId ||
    !underwriting ||
    underwriting.id !== row.underwritingDecisionId
  )
    return { ok: false, code: 'DECISION_SUPERSEDED' };
  const kyb = await db.kybSubmission.findFirst({
    where: { businessId: row.businessId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });
  if (!kyb || kyb.id !== kybDecision.kybSubmissionId)
    return { ok: false, code: 'KYB_SUBMISSION_SUPERSEDED' };
  const [approver, underwritingReviewer] = await Promise.all([
    db.staffMember.findUnique({ where: { id: kybDecision.actorStaffId } }),
    underwriting.decidedBy
      ? db.staffMember.findUnique({ where: { id: underwriting.decidedBy } })
      : Promise.resolve(null),
  ]);
  return validateIssuance({
    kyb,
    latestKybDecision: kybDecision,
    underwriting,
    approver,
    underwritingReviewer,
    now,
  });
}

/** Call in the same database transaction that commits an approved underwriting decision. */
export async function enqueueApprovedDecision(
  db: Db,
  args: { businessId: string; kybDecisionId: string; underwritingDecisionId: string },
): Promise<PassportIssuance> {
  const check = await currentEligibility(db, args);
  if (!check.ok) throw new Error(`Issuance ineligible: ${check.code}`);
  const existing = await db.passportIssuance.findUnique({ where: { businessId: args.businessId } });
  if (existing) {
    if (
      existing.kybDecisionId !== args.kybDecisionId ||
      existing.underwritingDecisionId !== args.underwritingDecisionId
    )
      throw new Error(
        'Passport issuance already exists for a different decision; manual review required',
      );
    return existing;
  }
  return db.passportIssuance.create({
    data: {
      ...args,
      status: 'Pending',
      events: {
        create: { toStatus: 'Pending', reasonCode: 'APPROVED_DECISIONS_ENQUEUED', actor: 'outbox' },
      },
    },
  });
}

/** Recovery scanner for approvals committed before an outbox hook is installed. */
export async function discoverIssuanceCandidates(limit = 100): Promise<number> {
  const decisions = await prisma.kybDecision.findMany({
    where: { kind: 'Approve', business: { passportIssuance: null } },
    orderBy: [{ decidedAt: 'asc' }, { id: 'asc' }],
    take: limit,
  });
  let queued = 0;
  for (const decision of decisions) {
    const latest = await prisma.underwritingDecision.findFirst({
      where: { businessId: decision.businessId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    if (!latest) continue;
    try {
      await prisma.$transaction(
        async (tx) => {
          await enqueueApprovedDecision(tx, {
            businessId: decision.businessId,
            kybDecisionId: decision.id,
            underwritingDecisionId: latest.id,
          });
        },
        { isolationLevel: 'Serializable' },
      );
      queued += 1;
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
    }
  }
  return queued;
}

export async function claimNextIssuance(now = new Date()): Promise<PassportIssuance | null> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = await prisma.passportIssuance.findFirst({
      where: {
        status: {
          in: ['Pending', 'Approved', 'ReadyToSign', 'Submitted', 'Confirmed', 'Retrying'],
        },
        nextAttemptAt: { lte: now },
        OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }],
      },
      orderBy: [{ nextAttemptAt: 'asc' }, { createdAt: 'asc' }],
    });
    if (!candidate) return null;
    const owner = randomUUID();
    const claimed = await prisma.passportIssuance.updateMany({
      where: {
        id: candidate.id,
        status: candidate.status,
        OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }],
      },
      data: { leaseOwner: owner, leaseUntil: new Date(now.getTime() + 300_000) },
    });
    if (claimed.count === 1)
      return prisma.passportIssuance.findUnique({ where: { id: candidate.id } });
  }
  return null;
}

const ALLOWED: Record<PassportIssuanceStatus, readonly PassportIssuanceStatus[]> = {
  Pending: ['Approved', 'Retrying', 'ManualReview'],
  Approved: ['ReadyToSign', 'Confirmed', 'Retrying', 'ManualReview'],
  ReadyToSign: ['Submitted', 'Confirmed', 'Failed', 'Retrying', 'ManualReview'],
  Submitted: ['Confirmed', 'Retrying', 'ManualReview'],
  Confirmed: ['Reconciled', 'Retrying', 'ManualReview'],
  Reconciled: [],
  Failed: ['Retrying', 'ManualReview'],
  Retrying: ['ReadyToSign', 'Submitted', 'Confirmed', 'ManualReview'],
  ManualReview: [],
};

export async function transition(
  row: PassportIssuance,
  toStatus: PassportIssuanceStatus,
  reasonCode: string,
  data: Prisma.PassportIssuanceUpdateManyMutationInput = {},
): Promise<void> {
  if (!ALLOWED[row.status].includes(toStatus))
    throw new Error(`Invalid issuance transition ${row.status} -> ${toStatus}`);
  if (!row.leaseOwner) throw new Error('Issuance transition requires a lease');
  await prisma.$transaction(async (tx) => {
    const updated = await tx.passportIssuance.updateMany({
      where: {
        id: row.id,
        status: row.status,
        leaseOwner: row.leaseOwner,
        leaseUntil: { gt: new Date() },
      },
      data: { ...data, status: toStatus, leaseOwner: null, leaseUntil: null },
    });
    if (updated.count !== 1) throw new Error('Issuance lease or state changed');
    await tx.passportIssuanceEvent.create({
      data: {
        issuanceId: row.id,
        fromStatus: row.status,
        toStatus,
        reasonCode,
        actor: 'issuance-worker',
        txHash:
          typeof data.transactionHash === 'string' ? data.transactionHash : row.transactionHash,
      },
    });
  });
}

export async function defer(row: PassportIssuance, code: string, delaySeconds = 30): Promise<void> {
  await transition(row, 'Retrying', code, {
    retryCount: { increment: 1 },
    nextAttemptAt: new Date(Date.now() + delaySeconds * 1000),
    lastErrorCode: code,
  });
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}
