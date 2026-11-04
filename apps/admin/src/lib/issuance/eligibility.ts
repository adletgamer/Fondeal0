import { createHash } from 'node:crypto';
import type {
  KybDecision,
  KybSubmission,
  StaffMember,
  UnderwritingDecision,
} from '@fondealo/database';
import { canonicalJson } from '../kyb/record';

export interface IssuanceInputs {
  kyb: KybSubmission;
  latestKybDecision: KybDecision | null;
  underwriting: UnderwritingDecision | null;
  approver: StaffMember | null;
  underwritingReviewer: StaffMember | null;
  now: Date;
}

export type IssuanceEligibility =
  | { ok: true; submissionHash: string; credentialHash: string; expiresAt: number }
  | { ok: false; code: string };

/** Re-run against current records immediately before requesting a signature. */
export function validateIssuance(input: IssuanceInputs): IssuanceEligibility {
  const {
    kyb,
    latestKybDecision: decision,
    underwriting,
    approver,
    underwritingReviewer,
    now,
  } = input;
  if (kyb.status !== 'Accepted' || kyb.provider === 'sandbox' || !kyb.reviewedAt)
    return { ok: false, code: 'KYB_NOT_VERIFIED' };
  if (
    !decision ||
    decision.kind !== 'Approve' ||
    decision.kybSubmissionId !== kyb.id ||
    decision.businessId !== kyb.businessId
  )
    return { ok: false, code: 'KYB_DECISION_NOT_CURRENT' };
  if (!decision.expiresAt || decision.expiresAt <= now)
    return { ok: false, code: 'KYB_APPROVAL_EXPIRED' };
  if (
    !approver ||
    approver.id !== decision.actorStaffId ||
    approver.status !== 'Active' ||
    !approver.roles.includes('Approver')
  )
    return { ok: false, code: 'KYB_REVIEWER_UNAUTHORIZED' };
  if (
    !underwriting ||
    underwriting.status !== 'Approved' ||
    underwriting.businessId !== kyb.businessId ||
    underwriting.kybSubmissionId !== kyb.id
  )
    return { ok: false, code: 'UNDERWRITING_NOT_APPROVED' };
  if (
    !underwriting.expiresAt ||
    underwriting.expiresAt <= now ||
    !underwriting.decidedBy ||
    !underwriting.policyVersion.trim()
  )
    return { ok: false, code: 'UNDERWRITING_EXPIRED_OR_UNATTRIBUTED' };
  if (
    !underwritingReviewer ||
    underwritingReviewer.id !== underwriting.decidedBy ||
    underwritingReviewer.status !== 'Active' ||
    !underwritingReviewer.roles.includes('Approver')
  )
    return { ok: false, code: 'UNDERWRITING_REVIEWER_UNAUTHORIZED' };
  if (
    !Array.isArray(underwriting.evidenceRefs) ||
    underwriting.evidenceRefs.length === 0 ||
    !underwriting.maxPrincipalStroops ||
    !underwriting.maxTermDays ||
    underwriting.maxAprBps === null
  )
    return { ok: false, code: 'UNDERWRITING_LIMITS_MISSING' };
  if (
    underwriting.maxPrincipalStroops <= 0n ||
    underwriting.maxTermDays <= 0 ||
    underwriting.maxAprBps < 0 ||
    underwriting.maxAprBps > 6000
  )
    return { ok: false, code: 'UNDERWRITING_LIMITS_INVALID' };
  if (
    !kyb.dataHash ||
    !isHash(kyb.dataHash) ||
    !decision.credentialCommitment ||
    !isHash(decision.credentialCommitment) ||
    !decision.commitmentSalt ||
    !/^[0-9a-f]{64}$/.test(decision.commitmentSalt)
  )
    return { ok: false, code: 'COMMITMENT_MISSING' };
  const expected = createHash('sha256')
    .update(
      canonicalJson({
        domain: 'fondealo:kyb-credential:v1',
        credentialType: 'KYB_VERIFIED',
        salt: decision.commitmentSalt,
        decisionId: decision.id,
        policyVersion: decision.policyVersion,
        evidenceSnapshotHash: decision.evidenceSnapshotHash,
        issuedAt: decision.decidedAt.toISOString(),
        expiresAt: decision.expiresAt.toISOString(),
      }),
    )
    .digest('hex');
  if (normalizeHash(decision.credentialCommitment) !== expected)
    return { ok: false, code: 'COMMITMENT_MISMATCH' };
  return {
    ok: true,
    submissionHash: `0x${normalizeHash(kyb.dataHash)}`,
    credentialHash: `0x${expected}`,
    expiresAt: Math.floor(decision.expiresAt.getTime() / 1000),
  };
}

export function normalizeHash(hash: string): string {
  return hash.replace(/^0x/, '').toLowerCase();
}
function isHash(value: string): boolean {
  return /^(0x)?[0-9a-fA-F]{64}$/.test(value);
}
