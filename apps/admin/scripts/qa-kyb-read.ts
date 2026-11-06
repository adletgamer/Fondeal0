import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { prisma } from '@fondealo/database';
import { getCase, listBusinesses, listCases } from '../src/lib/data';

/** Rollback-only QA against isolated Neon. Never print connection strings or row contents. */
async function main() {
  const url = process.env.DATABASE_URL;
  assert(url, 'DATABASE_URL is required');
  assert.equal(process.env.ADMIN_AUTH_ENV, 'isolated-neon-qa');
  assert.equal(new URL(url).hostname.startsWith('ep-weathered-fog-b8397pqg'), true);
  assert(!process.env.VERCEL_ENV, 'Do not run this check in a Vercel deployment');
  process.env.ADMIN_KYB_DATA_SOURCE = 'database';

  const staff = {
    id: 'read-only-qa',
    personId: 'read-only-qa',
    name: 'QA',
    roles: ['Reviewer'] as const,
    status: 'Active' as const,
    preview: false,
  };
  const [businessCount, submissionCount, result, businesses, missingCase] = await Promise.all([
    prisma.business.count(),
    prisma.kybSubmission.count(),
    listCases(staff, new Date()),
    listBusinesses(staff),
    getCase(staff, 'nonexistent-qa-case', new Date()),
  ]);
  assert.equal(result.total, submissionCount);
  assert.equal(businesses.total, businessCount);
  assert.equal(missingCase, null);
  assert(result.cases.every((c) => !/\d{8,}/.test(c.taxId)));

  // The fixture exists only inside this transaction. A deliberate error rolls back
  // the business, submission, evidence, provider check and sensitive-read audit together.
  const rollback = new Error('QA_ROLLBACK');
  const marker = randomUUID();
  let fixtureVerified = false;
  try {
    await prisma.$transaction(
      async (tx) => {
        const business = await tx.business.create({
          data: {
            stellarAddress: `QA-${marker}`,
            legalName: `QA Test ${marker}`,
            country: 'PE',
            taxId: `QA-${marker}`,
            sector: 'Prueba',
          },
        });
        const submission = await tx.kybSubmission.create({
          data: {
            businessId: business.id,
            status: 'Accepted',
            provider: 'sandbox',
            fields: {
              representativeName: 'Persona ficticia',
              representativeRelationship: 'Titular',
            },
            consentVersion: 'qa-v1',
          },
        });
        await tx.evidenceReference.create({
          data: {
            businessId: business.id,
            kybSubmissionId: submission.id,
            kind: 'tax-id',
            sourceType: 'self-declared',
            status: 'Declared',
          },
        });
        await tx.providerCheck.create({
          data: {
            businessId: business.id,
            kybSubmissionId: submission.id,
            idempotencyKey: `qa-${marker}`,
            providerId: 'sandbox',
            sourceType: 'synthetic',
            checkType: 'Formato',
            result: 'SyntheticPass',
            checkedAt: new Date(),
            reasonCodes: [],
          },
        });

        const [dbCount, queue, companyList, detail] = await Promise.all([
          tx.kybSubmission.count({ where: { businessId: business.id } }),
          listCases(staff, new Date(), { query: business.legalName }, tx),
          listBusinesses(staff, { query: business.legalName }, tx),
          getCase(staff, submission.id, new Date(), tx),
        ]);
        assert.equal(dbCount, 1);
        assert.equal(queue.total, dbCount);
        assert.equal(queue.cases[0]?.id, submission.id);
        assert.equal(queue.cases[0]?.status, 'Received');
        assert.equal(companyList.total, 1);
        assert.equal(companyList.businesses[0]?.submissionCount, 1);
        assert.equal(detail?.status, 'Received');
        assert.equal(detail?.evidence[0]?.state, 'Declared');
        assert.equal(detail?.checks[0]?.result, 'Prueba sintética');
        assert(!JSON.stringify(detail).includes(business.taxId ?? ''));
        const audit = await tx.staffAuditEvent.findFirst({
          where: { actorStaffId: staff.id, action: 'case.detail.read' },
          orderBy: { createdAt: 'desc' },
        });
        assert.equal((audit?.metadata as { submissionId?: string })?.submissionId, submission.id);
        fixtureVerified = true;
        throw rollback;
      },
      { timeout: 30_000 },
    );
  } catch (error) {
    if (error !== rollback && (!(error instanceof Error) || error.message !== rollback.message))
      throw error;
  }
  assert(fixtureVerified, 'The non-empty transaction was not verified');
  const [afterBusinesses, afterSubmissions] = await Promise.all([
    prisma.business.count(),
    prisma.kybSubmission.count(),
  ]);
  assert.equal(afterBusinesses, businessCount);
  assert.equal(afterSubmissions, submissionCount);
  console.log(
    JSON.stringify({
      branch: 'admin-auth-qa',
      businesses: businessCount,
      submissions: submissionCount,
      queueTotal: result.total,
      businessListTotal: businesses.total,
      pageRows: result.cases.length,
      transactionalFixture: 'verified-and-rolled-back',
    }),
  );
}

main()
  .catch((error) => {
    console.error('KYB read QA failed:', error instanceof Error ? error.name : 'UnknownError');
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
