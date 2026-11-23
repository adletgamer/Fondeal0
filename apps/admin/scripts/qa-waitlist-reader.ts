/**
 * Reads the waitlist through `WAITLIST_DATABASE_URL` exactly as /waitlist does,
 * and proves the reader role cannot touch anything else. Run against an
 * isolated database only:
 *   node --conditions=react-server --import tsx scripts/qa-waitlist-reader.ts
 */
import assert from 'node:assert/strict';
import { PrismaClient } from '@fondealo/database';
import {
  getWaitlistEntry,
  listWaitlist,
  parseFilters,
  waitlistStats,
  WaitlistForbidden,
} from '../src/lib/waitlist/reader';

const owner = { id: 'qa', personId: 'qa', roles: ['Owner'] as const, status: 'Active' as const };
const reviewer = { ...owner, roles: ['Reviewer'] as const };
const email = process.env.QA_WAITLIST_EMAIL!;

const stats = await waitlistStats(owner);
const list = await listWaitlist(owner, parseFilters({ q: email }));
assert.equal(list.total, 1, 'search by email finds the registration');
const row = list.rows[0]!;
const byName = await listWaitlist(owner, parseFilters({ q: 'ñúñez' }));
assert.equal(byName.total, 1, 'accent-aware, case-insensitive name search');
const filtered = await listWaitlist(owner, parseFilters({ profile: 'Funder' }));
assert.ok(!filtered.rows.some((r) => r.id === row.id), 'profile filter excludes it');
const detail = await getWaitlistEntry(owner, row.id);
assert.ok(detail && !('ipHash' in detail), 'detail never carries the IP hash');
await assert.rejects(listWaitlist(reviewer, parseFilters({})), WaitlistForbidden);

const raw = new PrismaClient({ datasourceUrl: process.env.WAITLIST_DATABASE_URL, log: [] });
for (const table of ['Business', 'KybSubmission', 'UserWallet']) {
  await assert.rejects(
    raw.$queryRawUnsafe(`SELECT 1 FROM "${table}" LIMIT 1`),
    /permission denied/,
  );
}
await assert.rejects(
  raw.$executeRawUnsafe(`UPDATE "WaitlistEntry" SET "companyName" = 'x'`),
  /permission denied/,
);
await raw.$disconnect();

console.log(
  JSON.stringify(
    {
      stats,
      row: {
        fullName: row.fullName,
        companyName: row.companyName,
        profile: row.profile,
        country: row.country,
        interviewOptIn: row.interviewOptIn,
        welcomeEmail: row.welcomeEmail?.status,
      },
      consentVersion: detail!.consentVersion,
      readerDenied: ['Business', 'KybSubmission', 'UserWallet', 'UPDATE WaitlistEntry'],
    },
    null,
    2,
  ),
);
process.exit(0);
