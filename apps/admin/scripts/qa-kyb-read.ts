import assert from 'node:assert/strict';
import { prisma } from '@fondealo/database';
import { getCase, listBusinesses, listCases } from '../src/lib/data';

/** Read-only smoke check against the isolated Neon QA branch. Never print connection strings or PII. */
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
  console.log(
    JSON.stringify({
      branch: 'admin-auth-qa',
      businesses: businessCount,
      submissions: submissionCount,
      queueTotal: result.total,
      businessListTotal: businesses.total,
      pageRows: result.cases.length,
    }),
  );
}

main()
  .catch((error) => {
    console.error('KYB read QA failed:', error instanceof Error ? error.message : 'unknown error');
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
