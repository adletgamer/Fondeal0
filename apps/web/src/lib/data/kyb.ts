import { prisma } from '@fondealo/database';
import { reasonCode } from '@fondealo/types';
import { describeError } from '@/lib/auth/session';
import { canRequestFinancing } from '@/lib/underwriting/eligibility';

export interface KybState {
  status: 'None' | 'Accepted' | 'Rejected' | 'Processing';
  legalName: string | null;
  country: string | null;
  sector: string | null;
  providerRef: string | null;
  provider: string | null;
  reviewedAt: string | null;
  underwritingStatus: 'Review' | 'Approved' | 'Declined' | null;
  eligible: boolean;
  /**
   * The latest human review of this submission by Fondealo staff, if any.
   * `messages` are the reviewer's reason codes in the business-facing wording;
   * the internal note never leaves the Admin.
   */
  review: KybReview | null;
}

export interface KybReview {
  status: 'InReview' | 'NeedsInformation' | 'Approved' | 'Rejected' | 'ReviewDue';
  messages: string[];
  decidedAt: string;
}

const NONE: KybState = {
  status: 'None',
  legalName: null,
  country: null,
  sector: null,
  providerRef: null,
  provider: null,
  reviewedAt: null,
  underwritingStatus: null,
  eligible: false,
  review: null,
};

type DecisionRow = {
  toStatus: string;
  reasonCodes: unknown;
  decidedAt: Date;
  expiresAt: Date | null;
};

/** The business-facing view of the latest staff decision. Pure, so it is unit-tested. */
export function kybReview(decision: DecisionRow | null | undefined, now: Date): KybReview | null {
  if (!decision || decision.toStatus === 'Received') return null;
  let status = decision.toStatus as KybReview['status'];
  if (status === 'Approved' && decision.expiresAt && decision.expiresAt <= now)
    status = 'ReviewDue';
  const codes = Array.isArray(decision.reasonCodes) ? decision.reasonCodes : [];
  const messages =
    status === 'NeedsInformation' || status === 'Rejected'
      ? codes.flatMap((c) => {
          const r = typeof c === 'string' ? reasonCode(c) : undefined;
          return r ? [r.userMessage] : [];
        })
      : [];
  return { status, messages, decidedAt: decision.decidedAt.toISOString() };
}

/** The business's latest KYB decision, or `null` if the database can't be reached. */
export async function getKybState(address: string): Promise<KybState | null> {
  try {
    const business = await prisma.business.findUnique({
      where: { stellarAddress: address },
      include: {
        kybSubmissions: {
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: 1,
          include: {
            kybDecisions: {
              select: { toStatus: true, reasonCodes: true, decidedAt: true, expiresAt: true },
              orderBy: [{ decidedAt: 'desc' }, { id: 'desc' }],
              take: 1,
            },
          },
        },
        underwritingDecisions: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 1 },
        passport: true,
      },
    });
    const latest = business?.kybSubmissions[0];
    if (!business || !latest) return NONE;
    const decision = business.underwritingDecisions[0] ?? null;
    const now = new Date();
    return {
      status: latest.status,
      legalName: business.legalName,
      country: business.country,
      sector: business.sector,
      providerRef: latest.providerRef,
      provider: latest.provider,
      reviewedAt: latest.reviewedAt?.toISOString() ?? null,
      underwritingStatus: decision?.kybSubmissionId === latest.id ? decision.status : null,
      eligible: canRequestFinancing({
        kyb: latest,
        decision,
        passport: business.passport,
        amountStroops: 1n,
        termDays: 1,
        aprBps: 0,
        now,
      }),
      review: kybReview(latest.kybDecisions[0], now),
    };
  } catch (err) {
    console.error('[kyb] getKybState failed:', describeError(err));
    return null;
  }
}
