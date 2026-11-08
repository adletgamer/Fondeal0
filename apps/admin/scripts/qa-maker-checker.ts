/**
 * Maker-checker parity between the app (`validateDecision`) and PostgreSQL
 * (`KybDecision_maker_checker`, `fdo_admin_person_maker_checker`,
 * `fdo_kyb_solo_requires_sandbox`). Every scenario runs in its own transaction
 * that is always rolled back, so append-only tables keep nothing.
 *
 * Isolated databases only: local PostgreSQL or a pinned Neon QA branch.
 */
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { prisma, type Prisma } from '@fondealo/database';
import { assertIsolatedAdminDatabase } from '../src/lib/auth/invitations';
import { validateDecision } from '../src/lib/kyb/decision';
import { REQUIRED_ITEM_IDS } from '../src/lib/kyb/policy';
import type { SeparationMode, StaffRole } from '../src/lib/kyb/types';

assertIsolatedAdminDatabase();

class Rollback extends Error {}

type Scenario = {
  name: string;
  /** Which seeded account prepared the case; null records no preparer. */
  preparer: 'ownerA' | 'approver' | null;
  decider: 'ownerA' | 'ownerB' | 'approver';
  separation: SeparationMode;
  provider: string;
  /** Expected PostgreSQL error, or null when the insert must succeed. */
  dbError: string | null;
};

const scenarios: Scenario[] = [
  {
    name: 'two Owner accounts of one person cannot prepare and approve',
    preparer: 'ownerA',
    decider: 'ownerB',
    separation: 'enforced',
    provider: 'manual-review',
    dbError: 'admin_person_maker_checker',
  },
  {
    name: 'the same account cannot prepare and approve',
    preparer: 'ownerA',
    decider: 'ownerA',
    separation: 'enforced',
    provider: 'manual-review',
    dbError: 'admin_person_maker_checker',
  },
  {
    name: 'a second human approver can complete the case',
    preparer: 'ownerA',
    decider: 'approver',
    separation: 'enforced',
    provider: 'manual-review',
    dbError: null,
  },
  {
    name: 'an Owner can approve what a different person prepared',
    preparer: 'approver',
    decider: 'ownerB',
    separation: 'enforced',
    provider: 'manual-review',
    dbError: null,
  },
  {
    name: 'an enforced decision needs a recorded preparer',
    preparer: null,
    decider: 'approver',
    separation: 'enforced',
    provider: 'manual-review',
    dbError: 'admin_person_maker_checker',
  },
  {
    name: 'solo cannot be recorded on a real submission',
    preparer: 'ownerA',
    decider: 'ownerB',
    separation: 'solo',
    provider: 'manual-review',
    dbError: 'kyb_solo_requires_sandbox',
  },
  {
    name: 'solo still works on synthetic sandbox data',
    preparer: 'ownerA',
    decider: 'ownerB',
    separation: 'solo',
    provider: 'sandbox',
    dbError: null,
  },
];

async function seed(tx: Prisma.TransactionClient, provider: string) {
  const owner = await tx.adminPerson.create({ data: {} });
  const other = await tx.adminPerson.create({ data: {} });
  const staff = async (personId: string, roles: StaffRole[]) =>
    tx.staffMember.create({
      data: { personId, email: `qa-${randomUUID()}@example.test`, roles, status: 'Active' },
    });
  const accounts = {
    ownerA: await staff(owner.id, ['Owner']),
    ownerB: await staff(owner.id, ['Owner']),
    approver: await staff(other.id, ['Approver']),
  };
  const business = await tx.business.create({
    data: { stellarAddress: `G${randomUUID()}`, legalName: 'QA Maker Checker SAC', country: 'PE' },
  });
  const submission = await tx.kybSubmission.create({
    data: { businessId: business.id, provider, fields: {} },
  });
  return { accounts, business, submission };
}

async function dbVerdict(s: Scenario): Promise<string | null> {
  try {
    await prisma.$transaction(async (tx) => {
      const { accounts, business, submission } = await seed(tx, s.provider);
      const preparer = s.preparer ? accounts[s.preparer] : null;
      await tx.kybDecision.create({
        data: {
          businessId: business.id,
          kybSubmissionId: submission.id,
          kind: 'Approve',
          fromStatus: 'InReview',
          toStatus: 'Approved',
          actorStaffId: accounts[s.decider].id,
          preparedByStaffId: preparer?.id ?? null,
          separationMode: s.separation,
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
      throw new Rollback();
    });
  } catch (error) {
    if (error instanceof Rollback) return null;
    return error instanceof Error ? error.message : String(error);
  }
  throw new Error('Scenario transaction was not rolled back');
}

function appVerdict(s: Scenario): boolean {
  // Same shape as the seed, with stable ids for the pure validator.
  const people = { ownerA: 'person-owner', ownerB: 'person-owner', approver: 'person-other' };
  const roles: Record<Scenario['decider'], StaffRole[]> = {
    ownerA: ['Owner'],
    ownerB: ['Owner'],
    approver: ['Approver'],
  };
  return validateDecision({
    kind: 'Approve',
    from: 'InReview',
    actor: {
      id: s.decider,
      personId: people[s.decider],
      roles: roles[s.decider],
      status: 'Active',
    },
    preparedBy: s.preparer,
    preparedByPersonId: s.preparer ? people[s.preparer] : null,
    separation: s.separation,
    checklist: REQUIRED_ITEM_IDS.map((itemId) => ({
      itemId,
      outcome: 'Confirmed',
      source: 'official-registry',
      note: '',
    })),
    reasonCodes: [],
    note: '',
    env: 'testnet',
  }).ok;
}

try {
  for (const s of scenarios) {
    const db = await dbVerdict(s);
    if (s.dbError)
      assert.ok(db?.includes(s.dbError), `${s.name}: expected ${s.dbError}, got ${db}`);
    else assert.equal(db, null, `${s.name}: expected success, got ${db}`);
    // `solo` on real data is the database's call alone; the app reads solo from env.
    if (s.separation === 'enforced') {
      assert.equal(appVerdict(s), db === null, `${s.name}: app and PostgreSQL disagree`);
    }
    process.stdout.write(`ok - ${s.name}\n`);
  }
  process.stdout.write(`QA maker-checker: ${scenarios.length} scenarios passed.\n`);
} finally {
  await prisma.$disconnect();
}
