import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAKER_CHECKER_MESSAGES } from './decision';
import {
  WRITER_MESSAGES,
  isIdempotencyKey,
  parseDecisionRequest,
  recordKybDecision,
  submissionProjection,
  writerErrorMessage,
} from './decision-writer';
import { REQUIRED_ITEM_IDS } from './policy';
import type { StaffRole } from './types';

const now = new Date('2026-11-26T15:00:00Z');
const KEY = '7b1f2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';

type Decision = {
  kind: string;
  toStatus: string;
  expiresAt: Date | null;
  preparedByStaffId: string | null;
  preparedBy: { personId: string | null } | null;
  actorStaffId: string;
  actor: { personId: string | null };
};

function staffRow(id: string, personId: string, roles: StaffRole[]) {
  return { id, personId, roles, status: 'Active', person: { status: 'Active' } };
}

const claimBy = (staffId: string, personId: string): Decision => ({
  kind: 'Claim',
  toStatus: 'InReview',
  expiresAt: null,
  preparedByStaffId: staffId,
  preparedBy: { personId },
  actorStaffId: staffId,
  actor: { personId },
});

function fakeTx(opts: {
  staff: ReturnType<typeof staffRow> | null;
  grants?: boolean;
  decisions?: Decision[];
  provider?: string;
  previous?: { id: string; kybSubmissionId: string; actorStaffId: string; toStatus: string };
}) {
  return {
    $queryRaw: vi.fn().mockResolvedValue([{ ok: opts.grants ?? true }]),
    staffMember: { findUnique: vi.fn().mockResolvedValue(opts.staff) },
    kybDecision: {
      findUnique: vi.fn().mockResolvedValue(opts.previous ?? null),
      create: vi.fn().mockResolvedValue({}),
    },
    kybSubmission: {
      findUnique: vi.fn().mockResolvedValue({
        id: 'sub-1',
        businessId: 'biz-1',
        provider: opts.provider ?? 'manual-review',
        dataHash: '0xabc',
        evidenceReferences: [{ kind: 'tax-id', sourceType: 'self-declared', status: 'Declared' }],
        providerChecks: [],
        kybDecisions: opts.decisions ?? [],
      }),
      update: vi.fn().mockResolvedValue({}),
    },
    staffAuditEvent: { create: vi.fn().mockResolvedValue({}) },
  };
}

const approve = {
  kind: 'Approve' as const,
  checklist: REQUIRED_ITEM_IDS.map((itemId) => ({
    itemId,
    outcome: 'Confirmed' as const,
    source: 'official-registry' as const,
    note: '',
  })),
  reasonCodes: [],
  note: '',
};

beforeEach(() => {
  vi.stubEnv('ADMIN_ENV', 'testnet');
  vi.stubEnv('ADMIN_AUTH_ENV', 'isolated-development');
  vi.stubEnv('ADMIN_SEPARATION_OF_DUTIES', '');
});
afterEach(() => vi.unstubAllEnvs());

const record = (
  tx: ReturnType<typeof fakeTx>,
  request: Parameters<typeof recordKybDecision>[0]['request'],
  staffId: string,
) =>
  recordKybDecision({
    tx: tx as never,
    staffId,
    submissionId: 'sub-1',
    request,
    idempotencyKey: KEY,
    now,
  });

describe('parseDecisionRequest', () => {
  it('accepts a well-formed approval', () => {
    expect(parseDecisionRequest(approve)).toEqual(approve);
  });

  it('refuses unknown kinds, items, sources, repeated items and oversized notes', () => {
    expect(parseDecisionRequest({ ...approve, kind: 'ApproveAll' })).toBeNull();
    expect(
      parseDecisionRequest({
        ...approve,
        checklist: [{ itemId: 'made-up', outcome: 'Confirmed', source: null, note: '' }],
      }),
    ).toBeNull();
    expect(
      parseDecisionRequest({
        ...approve,
        checklist: [{ ...approve.checklist[0], source: 'my-cousin' }],
      }),
    ).toBeNull();
    expect(
      parseDecisionRequest({ ...approve, checklist: [approve.checklist[0], approve.checklist[0]] }),
    ).toBeNull();
    expect(parseDecisionRequest({ ...approve, note: 'x'.repeat(1001) })).toBeNull();
    expect(parseDecisionRequest(null)).toBeNull();
    expect(parseDecisionRequest([approve])).toBeNull();
  });

  it('drops fields the client should not send', () => {
    const parsed = parseDecisionRequest({ ...approve, separation: 'solo', actor: { id: 'x' } });
    expect(parsed).not.toHaveProperty('separation');
    expect(parsed).not.toHaveProperty('actor');
  });

  it('only takes a UUID as idempotency key', () => {
    expect(isIdempotencyKey(KEY)).toBe(true);
    expect(isIdempotencyKey('abc')).toBe(false);
    expect(isIdempotencyKey(42)).toBe(false);
  });
});

describe('recordKybDecision', () => {
  it('records a claim with the claimer as preparer and audits it', async () => {
    const tx = fakeTx({ staff: staffRow('rev-1', 'person-rev', ['Reviewer']) });
    const result = await record(
      tx,
      { kind: 'Claim', checklist: [], reasonCodes: [], note: '' },
      'rev-1',
    );
    expect(result).toMatchObject({ ok: true, toStatus: 'InReview', replayed: false });
    const data = tx.kybDecision.create.mock.calls[0]![0].data;
    expect(data).toMatchObject({
      kind: 'Claim',
      fromStatus: 'Received',
      toStatus: 'InReview',
      actorStaffId: 'rev-1',
      preparedByStaffId: 'rev-1',
      separationMode: 'enforced',
      credentialCommitment: null,
      commitmentSalt: null,
      expiresAt: null,
      idempotencyKey: KEY,
    });
    expect(tx.staffAuditEvent.create.mock.calls[0]![0].data).toMatchObject({
      actorStaffId: 'rev-1',
      action: 'kyb.decision.recorded',
    });
  });

  it('lets a second person approve, with a commitment, salt and expiry', async () => {
    const tx = fakeTx({
      staff: staffRow('apr-1', 'person-apr', ['Approver']),
      decisions: [claimBy('rev-1', 'person-rev')],
    });
    const result = await record(tx, approve, 'apr-1');
    expect(result).toMatchObject({ ok: true, toStatus: 'Approved' });
    const data = tx.kybDecision.create.mock.calls[0]![0].data;
    expect(data.preparedByStaffId).toBe('rev-1');
    expect(data.credentialCommitment).toMatch(/^0x[0-9a-f]{64}$/);
    expect(data.commitmentSalt).toMatch(/^[0-9a-f]{64}$/);
    expect(data.expiresAt).toBeInstanceOf(Date);
    expect(data.reasonCodes).toEqual(['POLICY_MET']);
    // The business sees a real, human verification in the same transaction.
    expect(tx.kybSubmission.update).toHaveBeenCalledWith({
      where: { id: 'sub-1' },
      data: { status: 'Accepted', reviewedAt: now, provider: 'manual-review' },
    });
  });

  it('refuses an approval by the person who prepared the case and writes nothing', async () => {
    const tx = fakeTx({
      staff: staffRow('owner-b', 'person-owner', ['Owner']),
      decisions: [claimBy('owner-a', 'person-owner')],
    });
    const result = await record(tx, approve, 'owner-b');
    expect(result).toEqual({ ok: false, errors: [MAKER_CHECKER_MESSAGES.samePerson] });
    expect(tx.kybDecision.create).not.toHaveBeenCalled();
    expect(tx.kybSubmission.update).not.toHaveBeenCalled();
    expect(tx.staffAuditEvent.create).not.toHaveBeenCalled();
  });

  it('uses the state stored in the database, not what the page showed', async () => {
    // The case is still Received: approving it is not a valid transition.
    const tx = fakeTx({ staff: staffRow('apr-1', 'person-apr', ['Approver']) });
    const result = await record(tx, approve, 'apr-1');
    expect(result.ok).toBe(false);
    expect(tx.kybDecision.create).not.toHaveBeenCalled();
  });

  it('never applies the single-operator exception to a real submission', async () => {
    vi.stubEnv('ADMIN_SEPARATION_OF_DUTIES', 'solo');
    const tx = fakeTx({
      staff: staffRow('owner-a', 'person-owner', ['Owner']),
      decisions: [claimBy('owner-a', 'person-owner')],
      provider: 'manual-review',
    });
    const result = await record(tx, approve, 'owner-a');
    expect(result.ok).toBe(false);
    expect(tx.kybDecision.create).not.toHaveBeenCalled();
  });

  it('keeps the single-operator exception for sandbox data in isolated Development', async () => {
    vi.stubEnv('ADMIN_SEPARATION_OF_DUTIES', 'solo');
    const tx = fakeTx({
      staff: staffRow('owner-a', 'person-owner', ['Owner']),
      decisions: [claimBy('owner-a', 'person-owner')],
      provider: 'sandbox',
    });
    const result = await record(tx, approve, 'owner-a');
    expect(result).toMatchObject({ ok: true });
    expect(tx.kybDecision.create.mock.calls[0]![0].data.separationMode).toBe('solo');
  });

  it('stops before writing when the database role lacks the decision grants', async () => {
    const tx = fakeTx({ staff: staffRow('rev-1', 'person-rev', ['Reviewer']), grants: false });
    const result = await record(
      tx,
      { kind: 'Claim', checklist: [], reasonCodes: [], note: '' },
      'rev-1',
    );
    expect(result).toEqual({ ok: false, errors: [WRITER_MESSAGES.noGrants] });
    expect(tx.staffMember.findUnique).not.toHaveBeenCalled();
    expect(tx.kybDecision.create).not.toHaveBeenCalled();
  });

  it('refuses an inactive account', async () => {
    const tx = fakeTx({
      staff: { ...staffRow('rev-1', 'person-rev', ['Reviewer']), status: 'Suspended' },
    });
    const result = await record(
      tx,
      { kind: 'Claim', checklist: [], reasonCodes: [], note: '' },
      'rev-1',
    );
    expect(result).toEqual({ ok: false, errors: [WRITER_MESSAGES.inactive] });
  });

  it('returns the earlier decision for a retried key and records nothing new', async () => {
    const tx = fakeTx({
      staff: staffRow('rev-1', 'person-rev', ['Reviewer']),
      previous: {
        id: 'dec-1',
        kybSubmissionId: 'sub-1',
        actorStaffId: 'rev-1',
        toStatus: 'InReview',
      },
    });
    const result = await record(
      tx,
      { kind: 'Claim', checklist: [], reasonCodes: [], note: '' },
      'rev-1',
    );
    expect(result).toEqual({ ok: true, decisionId: 'dec-1', toStatus: 'InReview', replayed: true });
    expect(tx.kybDecision.create).not.toHaveBeenCalled();
  });

  it('refuses a key that belongs to someone else', async () => {
    const tx = fakeTx({
      staff: staffRow('rev-1', 'person-rev', ['Reviewer']),
      previous: {
        id: 'dec-1',
        kybSubmissionId: 'sub-9',
        actorStaffId: 'rev-2',
        toStatus: 'InReview',
      },
    });
    const result = await record(
      tx,
      { kind: 'Claim', checklist: [], reasonCodes: [], note: '' },
      'rev-1',
    );
    expect(result).toEqual({ ok: false, errors: [WRITER_MESSAGES.duplicate] });
  });
});

describe('writerErrorMessage', () => {
  it('maps database refusals without forwarding the raw error', () => {
    expect(writerErrorMessage(new Error('admin_person_maker_checker'))).toBe(
      MAKER_CHECKER_MESSAGES.samePerson,
    );
    expect(writerErrorMessage(new Error('kyb_solo_requires_sandbox'))).toBe(
      WRITER_MESSAGES.soloSandbox,
    );
    expect(writerErrorMessage(Object.assign(new Error('x'), { code: 'P2034' }))).toBe(
      WRITER_MESSAGES.changed,
    );
    expect(writerErrorMessage(new Error('connection to RUC 20123456789 failed'))).toBe(
      WRITER_MESSAGES.unavailable,
    );
  });
});

describe('submissionProjection', () => {
  it('marks an enforced approval as a human review the web app treats as real', () => {
    expect(submissionProjection('Approved', 'enforced', now)).toEqual({
      status: 'Accepted',
      reviewedAt: now,
      provider: 'manual-review',
    });
  });

  it('keeps a single-operator approval on its sandbox provider', () => {
    expect(submissionProjection('Approved', 'solo', now)).toEqual({
      status: 'Accepted',
      reviewedAt: now,
    });
  });

  it('records a rejection and leaves every open state in review', () => {
    expect(submissionProjection('Rejected', 'enforced', now)).toEqual({
      status: 'Rejected',
      reviewedAt: now,
    });
    for (const open of ['InReview', 'NeedsInformation'] as const) {
      expect(submissionProjection(open, 'enforced', now)).toEqual({
        status: 'Processing',
        reviewedAt: null,
      });
    }
  });
});
