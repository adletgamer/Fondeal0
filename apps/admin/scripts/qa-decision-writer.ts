/**
 * End-to-end check of the KYB decision writer against a real PostgreSQL:
 * claim → approve through `recordKybDecision`, idempotent retry, the app's
 * maker-checker refusal, and the database's own refusals (maker-checker by
 * human, solo only on sandbox, append-only). Each scenario seeds its own rows
 * and runs in a transaction that is always rolled back.
 *
 * Isolated databases only: local PostgreSQL or a pinned Neon QA branch.
 */
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { prisma, Prisma } from '@fondealo/database';
import { assertIsolatedAdminDatabase } from '../src/lib/auth/invitations';
import { decisionWriterEnabled } from '../src/lib/env';
import { deriveCase } from '../src/lib/data';
import { MAKER_CHECKER_MESSAGES } from '../src/lib/kyb/decision';
import { recordKybDecision } from '../src/lib/kyb/decision-writer';
import { REQUIRED_ITEM_IDS } from '../src/lib/kyb/policy';
import type { StaffRole } from '../src/lib/kyb/types';

assertIsolatedAdminDatabase();
assert.equal(
  decisionWriterEnabled(),
  true,
  'set ADMIN_KYB_DECISIONS=record and ADMIN_KYB_DATA_SOURCE=database',
);

class Rollback extends Error {}
const now = new Date();
const claim = { kind: 'Claim' as const, checklist: [], reasonCodes: [], note: '' };
const approve = {
  kind: 'Approve' as const,
  checklist: REQUIRED_ITEM_IDS.map((itemId) => ({
    itemId,
    outcome: 'Confirmed' as const,
    source: 'reviewer-attested' as const,
    note: 'Consulté la ficha RUC en el portal tributario hoy; activo y habido.',
  })),
  reasonCodes: [],
  note: '',
};

async function seed(tx: Prisma.TransactionClient, provider: string) {
  const reviewerPerson = await tx.adminPerson.create({ data: {} });
  const approverPerson = await tx.adminPerson.create({ data: {} });
  const staff = (personId: string, roles: StaffRole[]) =>
    tx.staffMember.create({
      data: { personId, email: `qa-${randomUUID()}@example.test`, roles, status: 'Active' },
    });
  const reviewer = await staff(reviewerPerson.id, ['Reviewer']);
  const reviewerOwner = await staff(reviewerPerson.id, ['Owner']); // same human, second account
  const approver = await staff(approverPerson.id, ['Approver']);
  const business = await tx.business.create({
    data: {
      stellarAddress: `G${randomUUID()}`,
      legalName: 'QA Decision Writer SAC',
      country: 'PE',
    },
  });
  const submission = await tx.kybSubmission.create({
    data: {
      businessId: business.id,
      provider,
      fields: {},
      dataHash: `0x${randomBytes(32).toString('hex')}`,
    },
  });
  return { reviewer, reviewerOwner, approver, business, submission };
}

async function scenario(name: string, run: (tx: Prisma.TransactionClient) => Promise<void>) {
  try {
    await prisma.$transaction(
      async (tx) => {
        await run(tx);
        throw new Rollback();
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 20_000 },
    );
  } catch (error) {
    if (!(error instanceof Rollback)) {
      console.error(`FAIL ${name}`);
      throw error;
    }
  }
  console.log(`ok   ${name}`);
}

const write = (
  tx: Prisma.TransactionClient,
  staffId: string,
  submissionId: string,
  request: Parameters<typeof recordKybDecision>[0]['request'],
  idempotencyKey = randomUUID(),
) => recordKybDecision({ tx, staffId, submissionId, request, idempotencyKey, now });

async function main() {
  await scenario(
    'a reviewer claims, a second person approves, both are stored and audited',
    async (tx) => {
      const s = await seed(tx, 'manual-review');
      const claimed = await write(tx, s.reviewer.id, s.submission.id, claim);
      assert.equal(claimed.ok && claimed.toStatus, 'InReview');
      const approved = await write(tx, s.approver.id, s.submission.id, approve);
      assert.equal(approved.ok && approved.toStatus, 'Approved');

      const rows = await tx.kybDecision.findMany({
        where: { kybSubmissionId: s.submission.id },
        orderBy: { decidedAt: 'asc' },
        include: {
          preparedBy: { select: { personId: true } },
          actor: { select: { personId: true } },
        },
      });
      assert.equal(rows.length, 2);
      const [c, a] = rows;
      assert.equal(c!.preparedByStaffId, s.reviewer.id);
      assert.equal(a!.preparedByStaffId, s.reviewer.id);
      assert.equal(a!.actorStaffId, s.approver.id);
      assert.equal(a!.separationMode, 'enforced');
      assert.match(a!.credentialCommitment ?? '', /^0x[0-9a-f]{64}$/);
      assert.match(a!.commitmentSalt ?? '', /^[0-9a-f]{64}$/);
      assert.ok(a!.expiresAt && a!.expiresAt > now);
      // The submission the web app reads now says a person verified it.
      const projected = await tx.kybSubmission.findUniqueOrThrow({
        where: { id: s.submission.id },
      });
      assert.equal(projected.status, 'Accepted');
      assert.equal(projected.provider, 'manual-review');
      assert.ok(projected.reviewedAt);
      // The reader derives the same state from what was written.
      assert.equal(deriveCase([...rows].reverse(), now).status, 'Approved');
      const audits = await tx.staffAuditEvent.count({ where: { action: 'kyb.decision.recorded' } });
      assert.ok(audits >= 2);
    },
  );

  await scenario('a request for information and a rejection reach the submission', async (tx) => {
    const s = await seed(tx, 'manual-review');
    await write(tx, s.reviewer.id, s.submission.id, claim);
    const asked = await write(tx, s.reviewer.id, s.submission.id, {
      kind: 'RequestInformation',
      checklist: [],
      reasonCodes: ['MISSING_OWNERSHIP'],
      note: '',
    });
    assert.equal(asked.ok && asked.toStatus, 'NeedsInformation');
    let row = await tx.kybSubmission.findUniqueOrThrow({ where: { id: s.submission.id } });
    assert.equal(row.status, 'Processing');
    assert.equal(row.reviewedAt, null);
    const rejected = await write(tx, s.approver.id, s.submission.id, {
      kind: 'Reject',
      checklist: [],
      reasonCodes: ['TAX_ID_INACTIVE'],
      note: '',
    });
    assert.equal(rejected.ok && rejected.toStatus, 'Rejected');
    row = await tx.kybSubmission.findUniqueOrThrow({ where: { id: s.submission.id } });
    assert.equal(row.status, 'Rejected');
    assert.equal(row.provider, 'manual-review');
    assert.ok(row.reviewedAt);
    const latest = await tx.kybDecision.findFirstOrThrow({
      where: { kybSubmissionId: s.submission.id },
      orderBy: { decidedAt: 'desc' },
    });
    assert.deepEqual(latest.reasonCodes, ['TAX_ID_INACTIVE']);
  });

  await scenario('a sandbox approval in single-operator mode stays a simulation', async (tx) => {
    process.env.ADMIN_SEPARATION_OF_DUTIES = 'solo';
    try {
      const s = await seed(tx, 'sandbox');
      await write(tx, s.reviewer.id, s.submission.id, claim);
      const approved = await write(tx, s.reviewerOwner.id, s.submission.id, approve);
      assert.equal(approved.ok && approved.toStatus, 'Approved');
      const row = await tx.kybSubmission.findUniqueOrThrow({ where: { id: s.submission.id } });
      assert.equal(row.status, 'Accepted');
      assert.equal(row.provider, 'sandbox');
    } finally {
      delete process.env.ADMIN_SEPARATION_OF_DUTIES;
    }
  });

  await scenario(
    'a retried confirmation returns the same decision and stores one row',
    async (tx) => {
      const s = await seed(tx, 'manual-review');
      const key = randomUUID();
      const first = await write(tx, s.reviewer.id, s.submission.id, claim, key);
      const again = await write(tx, s.reviewer.id, s.submission.id, claim, key);
      assert.ok(first.ok && again.ok);
      assert.equal(again.ok && again.replayed, true);
      assert.equal(again.ok && first.ok && again.decisionId === first.decisionId, true);
      assert.equal(await tx.kybDecision.count({ where: { kybSubmissionId: s.submission.id } }), 1);
    },
  );

  await scenario('the app refuses an approval by a second account of the preparer', async (tx) => {
    const s = await seed(tx, 'manual-review');
    await write(tx, s.reviewer.id, s.submission.id, claim);
    const refused = await write(tx, s.reviewerOwner.id, s.submission.id, approve);
    assert.deepEqual(refused, { ok: false, errors: [MAKER_CHECKER_MESSAGES.samePerson] });
    assert.equal(await tx.kybDecision.count({ where: { kybSubmissionId: s.submission.id } }), 1);
  });

  await scenario('the app refuses approving a case nobody has claimed', async (tx) => {
    const s = await seed(tx, 'manual-review');
    const refused = await write(tx, s.approver.id, s.submission.id, approve);
    assert.equal(refused.ok, false);
    assert.equal(await tx.kybDecision.count({ where: { kybSubmissionId: s.submission.id } }), 0);
  });

  console.log('-- database refusals (writing around the app) --');

  await dbRefuses(
    'PostgreSQL refuses an approval by the same human',
    'admin_person_maker_checker',
    async (tx) => {
      const s = await seed(tx, 'manual-review');
      await write(tx, s.reviewer.id, s.submission.id, claim);
      await rawApproval(tx, s, s.reviewerOwner.id, 'enforced');
    },
  );

  await dbRefuses(
    'PostgreSQL refuses solo on a real submission',
    'kyb_solo_requires_sandbox',
    async (tx) => {
      const s = await seed(tx, 'manual-review');
      await write(tx, s.reviewer.id, s.submission.id, claim);
      await rawApproval(tx, s, s.reviewerOwner.id, 'solo');
    },
  );

  await dbRefuses('PostgreSQL keeps decisions append-only', 'append-only', async (tx) => {
    const s = await seed(tx, 'manual-review');
    const claimed = await write(tx, s.reviewer.id, s.submission.id, claim);
    assert.ok(claimed.ok);
    await tx.kybDecision.update({
      where: { id: claimed.ok ? claimed.decisionId : '' },
      data: { toStatus: 'Approved' },
    });
  });

  console.log('All decision-writer scenarios passed.');
}

async function rawApproval(
  tx: Prisma.TransactionClient,
  s: Awaited<ReturnType<typeof seed>>,
  actorStaffId: string,
  separationMode: 'enforced' | 'solo',
) {
  await tx.kybDecision.create({
    data: {
      businessId: s.business.id,
      kybSubmissionId: s.submission.id,
      kind: 'Approve',
      fromStatus: 'InReview',
      toStatus: 'Approved',
      actorStaffId,
      preparedByStaffId: s.reviewer.id,
      separationMode,
      policyVersion: 'qa',
      reasonCodes: ['POLICY_MET'],
      checklist: [],
      evidenceSnapshotHash: `0x${randomBytes(32).toString('hex')}`,
      credentialCommitment: `0x${randomBytes(32).toString('hex')}`,
      commitmentSalt: randomBytes(32).toString('hex'),
      expiresAt: new Date(Date.now() + 86_400_000),
      idempotencyKey: randomUUID(),
    },
  });
}

async function dbRefuses(
  name: string,
  expected: string,
  run: (tx: Prisma.TransactionClient) => Promise<void>,
) {
  try {
    await prisma.$transaction(async (tx) => {
      await run(tx);
      throw new Rollback();
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (error instanceof Rollback || !message.includes(expected)) {
      console.error(
        `FAIL ${name}: expected "${expected}", got ${error instanceof Rollback ? 'success' : message.slice(0, 200)}`,
      );
      process.exitCode = 1;
      return;
    }
  }
  console.log(`ok   ${name}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
