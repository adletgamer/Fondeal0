import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type {
  KybDecision,
  KybSubmission,
  StaffMember,
  UnderwritingDecision,
} from '@fondealo/database';
import { canonicalJson } from '../kyb/record';
import { validateIssuance, type IssuanceInputs } from './eligibility';

const now = new Date('2026-11-01T00:00:00Z');
const expiry = new Date('2026-12-01T00:00:00Z');
const decidedAt = new Date('2026-10-30T00:00:00Z');
const salt = 'a'.repeat(64);
const credentialHash = createHash('sha256')
  .update(
    canonicalJson({
      domain: 'fondealo:kyb-credential:v1',
      credentialType: 'KYB_VERIFIED',
      salt,
      decisionId: 'decision-1',
      policyVersion: 'kyb-v1',
      evidenceSnapshotHash: '0x' + 'b'.repeat(64),
      issuedAt: decidedAt.toISOString(),
      expiresAt: expiry.toISOString(),
    }),
  )
  .digest('hex');

function approved(): IssuanceInputs {
  return {
    now,
    kyb: {
      id: 'submission-1',
      businessId: 'business-1',
      status: 'Accepted',
      provider: 'registry',
      reviewedAt: decidedAt,
      dataHash: '0x' + 'c'.repeat(64),
    } as KybSubmission,
    latestKybDecision: {
      id: 'decision-1',
      businessId: 'business-1',
      kybSubmissionId: 'submission-1',
      kind: 'Approve',
      actorStaffId: 'approver-1',
      expiresAt: expiry,
      decidedAt,
      policyVersion: 'kyb-v1',
      evidenceSnapshotHash: '0x' + 'b'.repeat(64),
      commitmentSalt: salt,
      credentialCommitment: `0x${credentialHash}`,
    } as KybDecision,
    underwriting: {
      id: 'risk-1',
      businessId: 'business-1',
      kybSubmissionId: 'submission-1',
      status: 'Approved',
      decidedBy: 'approver-2',
      policyVersion: 'risk-v1',
      evidenceRefs: ['registry-check'],
      maxPrincipalStroops: 100_000_000n,
      maxTermDays: 180,
      maxAprBps: 1800,
      expiresAt: expiry,
    } as UnderwritingDecision,
    approver: { id: 'approver-1', status: 'Active', roles: ['Approver'] } as StaffMember,
    underwritingReviewer: {
      id: 'approver-2',
      status: 'Active',
      roles: ['Approver'],
    } as StaffMember,
  };
}

describe('Passport issuance eligibility', () => {
  it('accepts a current, evidenced, signed-off KYB and underwriting pair', () => {
    expect(validateIssuance(approved())).toEqual({
      ok: true,
      submissionHash: '0x' + 'c'.repeat(64),
      credentialHash: `0x${credentialHash}`,
      expiresAt: Math.floor(expiry.getTime() / 1000),
    });
  });
  it('rejects sandbox and rejected KYB', () => {
    const a = approved();
    a.kyb.provider = 'sandbox';
    expect(validateIssuance(a)).toMatchObject({ ok: false, code: 'KYB_NOT_VERIFIED' });
    a.kyb.provider = 'registry';
    a.kyb.status = 'Rejected';
    expect(validateIssuance(a)).toMatchObject({ ok: false, code: 'KYB_NOT_VERIFIED' });
  });
  it('rejects expired or superseded decisions', () => {
    const a = approved();
    a.latestKybDecision!.expiresAt = now;
    expect(validateIssuance(a)).toMatchObject({ ok: false, code: 'KYB_APPROVAL_EXPIRED' });
    a.latestKybDecision!.expiresAt = expiry;
    a.latestKybDecision!.kind = 'Reject';
    expect(validateIssuance(a)).toMatchObject({ ok: false, code: 'KYB_DECISION_NOT_CURRENT' });
    a.latestKybDecision!.kind = 'Approve';
    a.underwriting!.expiresAt = now;
    expect(validateIssuance(a)).toMatchObject({
      ok: false,
      code: 'UNDERWRITING_EXPIRED_OR_UNATTRIBUTED',
    });
  });
  it('rejects unauthorized reviewers and missing APR limits', () => {
    const a = approved();
    a.approver!.status = 'Suspended';
    expect(validateIssuance(a)).toMatchObject({ ok: false, code: 'KYB_REVIEWER_UNAUTHORIZED' });
    a.approver!.status = 'Active';
    a.underwriting!.maxAprBps = null;
    expect(validateIssuance(a)).toMatchObject({ ok: false, code: 'UNDERWRITING_LIMITS_MISSING' });
  });
  it('rejects tampered credential commitments', () => {
    const a = approved();
    a.latestKybDecision!.credentialCommitment = '0x' + 'd'.repeat(64);
    expect(validateIssuance(a)).toMatchObject({ ok: false, code: 'COMMITMENT_MISMATCH' });
  });
});
