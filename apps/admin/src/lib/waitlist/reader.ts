import 'server-only';
import type { WaitlistEmailStatus } from '@fondealo/database';
import { Prisma, PrismaClient, WaitlistCountry, WaitlistProfile } from '@fondealo/database';
import { can } from '../kyb/authz';
import type { Actor } from '../kyb/types';

/**
 * Read-only access to the public website's waitlist. Before ADR-0017 the website and
 * Admin used different databases, so this has its own connection (`WAITLIST_DATABASE_URL`),
 * meant for a PostgreSQL role that can only SELECT the two waitlist tables. It
 * never reads KYB, Business or Passport data, and every function re-checks the
 * caller's `waitlist.read` permission on the server.
 */
export class WaitlistNotConfigured extends Error {}
export class WaitlistForbidden extends Error {}

export const PAGE_SIZE = 25;

let client: PrismaClient | null = null;

export function waitlistReaderConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return !!env.WAITLIST_DATABASE_URL;
}

function reader(): PrismaClient {
  const url = process.env.WAITLIST_DATABASE_URL;
  if (!url) throw new WaitlistNotConfigured();
  client ??= new PrismaClient({ datasourceUrl: url, log: [] });
  return client;
}

function assertCanRead(staff: Actor): void {
  if (!can(staff, 'waitlist.read')) throw new WaitlistForbidden();
}

export interface WaitlistFilters {
  q: string;
  profile: WaitlistProfile | null;
  country: WaitlistCountry | null;
  interview: 'yes' | 'no' | null;
  from: string | null;
  to: string | null;
  page: number;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

/** Untrusted query string → validated filters. Unknown values are dropped. */
export function parseFilters(
  params: Record<string, string | string[] | undefined>,
): WaitlistFilters {
  const profile = one(params.profile);
  const country = one(params.country);
  const interview = one(params.interview);
  const from = one(params.from);
  const to = one(params.to);
  const page = Number.parseInt(one(params.page), 10);
  return {
    q: one(params.q).trim().slice(0, 100),
    profile: (Object.values(WaitlistProfile) as string[]).includes(profile)
      ? (profile as WaitlistProfile)
      : null,
    country: (Object.values(WaitlistCountry) as string[]).includes(country)
      ? (country as WaitlistCountry)
      : null,
    interview: interview === 'yes' || interview === 'no' ? interview : null,
    from: DAY.test(from) ? from : null,
    to: DAY.test(to) ? to : null,
    page: Number.isFinite(page) && page > 0 ? Math.min(page, 10_000) : 1,
  };
}

export function whereFor(f: WaitlistFilters): Prisma.WaitlistEntryWhereInput {
  const and: Prisma.WaitlistEntryWhereInput[] = [];
  if (f.q) {
    and.push({
      OR: [
        { fullName: { contains: f.q, mode: 'insensitive' } },
        { email: { contains: f.q, mode: 'insensitive' } },
        { companyName: { contains: f.q, mode: 'insensitive' } },
      ],
    });
  }
  if (f.profile) and.push({ profile: f.profile });
  if (f.country) and.push({ country: f.country });
  if (f.interview) and.push({ interviewOptIn: f.interview === 'yes' });
  if (f.from) and.push({ createdAt: { gte: new Date(`${f.from}T00:00:00.000Z`) } });
  if (f.to)
    and.push({
      createdAt: { lt: new Date(new Date(`${f.to}T00:00:00.000Z`).getTime() + 86_400_000) },
    });
  return and.length ? { AND: and } : {};
}

const rowSelect = {
  id: true,
  fullName: true,
  email: true,
  companyName: true,
  profile: true,
  country: true,
  interviewOptIn: true,
  createdAt: true,
  welcomeEmail: { select: { status: true } },
} satisfies Prisma.WaitlistEntrySelect;

export type WaitlistRow = Prisma.WaitlistEntryGetPayload<{ select: typeof rowSelect }>;

export async function listWaitlist(
  staff: Actor,
  filters: WaitlistFilters,
): Promise<{ rows: WaitlistRow[]; total: number; page: number; pages: number }> {
  assertCanRead(staff);
  const db = reader();
  const where = whereFor(filters);
  const total = await db.waitlistEntry.count({ where });
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(filters.page, pages);
  const rows = await db.waitlistEntry.findMany({
    where,
    select: rowSelect,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  });
  return { rows, total, page, pages };
}

export interface WaitlistStats {
  total: number;
  last7Days: number;
  interviewOptIns: number;
  byProfile: Partial<Record<WaitlistProfile, number>>;
  byCountry: Partial<Record<WaitlistCountry, number>>;
  byEmailStatus: Partial<Record<WaitlistEmailStatus | 'None', number>>;
  /** Registrations per ISO week, oldest first, the last eight weeks. */
  weekly: { week: string; count: number }[];
}

export async function waitlistStats(staff: Actor, now = new Date()): Promise<WaitlistStats> {
  assertCanRead(staff);
  const db = reader();
  const [total, last7Days, interviewOptIns, profiles, countries, statuses, withEmail, weekly] =
    await Promise.all([
      db.waitlistEntry.count(),
      db.waitlistEntry.count({
        where: { createdAt: { gte: new Date(now.getTime() - 7 * 86_400_000) } },
      }),
      db.waitlistEntry.count({ where: { interviewOptIn: true } }),
      db.waitlistEntry.groupBy({ by: ['profile'], _count: { _all: true } }),
      db.waitlistEntry.groupBy({ by: ['country'], _count: { _all: true } }),
      db.waitlistEmail.groupBy({ by: ['status'], _count: { _all: true } }),
      db.waitlistEmail.count(),
      db.$queryRaw<{ week: Date; count: number }[]>(Prisma.sql`
        SELECT date_trunc('week', "createdAt") AS week, COUNT(*)::int AS count
          FROM "WaitlistEntry"
         WHERE "createdAt" >= ${new Date(now.getTime() - 56 * 86_400_000)}
         GROUP BY 1 ORDER BY 1`),
    ]);
  const byEmailStatus: WaitlistStats['byEmailStatus'] = Object.fromEntries(
    statuses.map((s) => [s.status, s._count._all]),
  );
  if (total > withEmail) byEmailStatus.None = total - withEmail;
  return {
    total,
    last7Days,
    interviewOptIns,
    byProfile: Object.fromEntries(profiles.map((p) => [p.profile, p._count._all])),
    byCountry: Object.fromEntries(countries.map((c) => [c.country, c._count._all])),
    byEmailStatus,
    weekly: weekly.map((w) => ({ week: w.week.toISOString().slice(0, 10), count: w.count })),
  };
}

const detailSelect = {
  ...rowSelect,
  locale: true,
  consentVersion: true,
  consentAt: true,
  unsubscribedAt: true,
  welcomeEmail: {
    select: {
      status: true,
      attempts: true,
      lastError: true,
      sentAt: true,
      deliveredAt: true,
      bouncedAt: true,
      nextAttemptAt: true,
    },
  },
} satisfies Prisma.WaitlistEntrySelect;

export type WaitlistDetail = Prisma.WaitlistEntryGetPayload<{ select: typeof detailSelect }>;

/** One registration. Never returns the IP hash. */
export async function getWaitlistEntry(staff: Actor, id: string): Promise<WaitlistDetail | null> {
  assertCanRead(staff);
  if (!/^[a-z0-9]{10,40}$/i.test(id)) return null;
  return reader().waitlistEntry.findUnique({ where: { id }, select: detailSelect });
}
