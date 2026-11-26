import { Prisma, prisma } from '@fondealo/database';
import type { CaseView } from './cases';
import { fixtureCases } from './fixtures/cases';
import { maskTaxId } from './format';
import { can } from './kyb/authz';
import { KIND_LABEL } from './kyb/states';
import type { CaseStatus, DecisionKind, EvidenceSource } from './kyb/types';
import { publicHttpsOriginHost } from './auth/owner-ceremony';
import { previewEnabled, type StaffSession } from './auth/staff';
import { productionDatabaseError } from './database-target';

const PAGE_SIZE = 25;
type ReaderDb = Pick<
  Prisma.TransactionClient,
  '$queryRaw' | 'business' | 'kybSubmission' | 'staffAuditEvent'
>;
const STATUSES: CaseStatus[] = [
  'Received',
  'InReview',
  'NeedsInformation',
  'Approved',
  'Rejected',
  'ReviewDue',
];
const FILTER_STATUSES: Record<string, CaseStatus[]> = {
  todos: STATUSES,
  'por-revisar': ['Received', 'InReview', 'ReviewDue'],
  'falta-informacion': ['NeedsInformation'],
  aprobados: ['Approved'],
  rechazados: ['Rejected'],
};

export interface CasePage {
  source: 'examples' | 'database' | 'unavailable';
  cases: CaseView[];
  page: number;
  pageSize: number;
  total: number;
  counts: Record<CaseStatus, number>;
  query: string;
  filter: string;
}

export interface BusinessPage {
  source: 'examples' | 'database' | 'unavailable';
  businesses: {
    id: string;
    legalName: string;
    country: string;
    createdAt: string;
    submissionCount: number;
  }[];
  page: number;
  pageSize: number;
  total: number;
  query: string;
}

interface QueueRow {
  id: string;
  legalName: string;
  country: string;
  taxTail: string | null;
  sector: string | null;
  foundedYear: number | null;
  submittedAt: Date;
  status: CaseStatus;
  assignedTo: string | null;
  preparedBy: string | null;
  preparedByPersonId: string | null;
  consentVersion: string | null;
}

const detailArgs = Prisma.validator<Prisma.KybSubmissionDefaultArgs>()({
  select: {
    id: true,
    businessId: true,
    status: true,
    fields: true,
    consentVersion: true,
    createdAt: true,
    reviewedAt: true,
    business: {
      select: { legalName: true, country: true, taxId: true, sector: true, foundedYear: true },
    },
    evidenceReferences: {
      select: { id: true, kind: true, sourceType: true, status: true },
      orderBy: { createdAt: 'asc' },
    },
    providerChecks: {
      select: { id: true, providerId: true, checkType: true, result: true },
      orderBy: { checkedAt: 'asc' },
    },
    kybDecisions: {
      select: {
        id: true,
        kind: true,
        toStatus: true,
        expiresAt: true,
        preparedByStaffId: true,
        preparedBy: { select: { personId: true } },
        actorStaffId: true,
        decidedAt: true,
        actor: { select: { email: true, personId: true } },
      },
      orderBy: [{ decidedAt: 'desc' }, { id: 'desc' }],
      take: 200,
    },
    auditEvents: {
      select: { id: true, action: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: 100,
    },
  },
});
type DetailRow = Prisma.KybSubmissionGetPayload<typeof detailArgs>;

function assertReader(staff: StaffSession) {
  if (!can(staff, 'case.read')) throw new Error('Forbidden');
}

async function sanitizedRead<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch {
    // Never forward provider or database errors that may include business PII.
    throw new Error('KYB_READ_UNAVAILABLE');
  }
}

/**
 * Where real KYB cases may be read. Always an explicit opt-in
 * (`ADMIN_KYB_DATA_SOURCE=database`), then one of two modes:
 *
 * - isolated: local Development or the pinned Neon QA branch, never on Vercel.
 * - hosted (ADR-0017): Vercel Production only, with no operator mode set, a
 *   public https origin, and the production database guard passing, which
 *   means the pinned production host and the least-privilege admin role.
 *
 * A Vercel Preview never reads real cases. Reading is all this enables; writing
 * decisions has its own, narrower gate (`decisionWriterEnabled`).
 */
function databaseReaderEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.ADMIN_KYB_DATA_SOURCE !== 'database') return false;
  const isolated =
    ['isolated-development', 'isolated-neon-qa'].includes(env.ADMIN_AUTH_ENV ?? '') &&
    env.NODE_ENV !== 'production' &&
    !['preview', 'production'].includes(env.VERCEL_ENV ?? '');
  const hosted =
    env.VERCEL_ENV === 'production' &&
    !env.ADMIN_AUTH_ENV &&
    publicHttpsOriginHost(env.ADMIN_AUTH_URL) !== null &&
    productionDatabaseError(env) === null;
  return isolated || hosted;
}

/** The decision fields that define a case's state and who prepared it. */
export interface DecisionFacts {
  kind: DecisionKind;
  toStatus: CaseStatus;
  expiresAt: Date | null;
  preparedByStaffId: string | null;
  preparedBy: { personId: string | null } | null;
  actorStaffId: string;
  actor: { personId: string | null };
}

/**
 * State and preparer of a case from its decisions, newest first. Shared by the
 * reader and the decision writer, so both see the same case.
 */
export function deriveCase(
  decisions: readonly DecisionFacts[],
  now: Date,
): { status: CaseStatus; preparedBy: string | null; preparedByPersonId: string | null } {
  const latest = decisions[0];
  const claim = decisions.find((decision) => decision.kind === 'Claim');
  // KybSubmission.Accepted alone is not a human approval.
  let status: CaseStatus = latest ? latest.toStatus : 'Received';
  if (latest?.toStatus === 'Approved' && latest.expiresAt && latest.expiresAt <= now)
    status = 'ReviewDue';
  return {
    status,
    preparedBy: latest?.preparedByStaffId ?? claim?.actorStaffId ?? null,
    preparedByPersonId: latest?.preparedByStaffId
      ? (latest.preparedBy?.personId ?? null)
      : (claim?.actor.personId ?? null),
  };
}

export function sourceOf(value: string): EvidenceSource {
  if (value === 'official-registry' || value === 'third-party' || value === 'reviewer-attested')
    return value;
  return 'declared-only';
}

function safeField(fields: Prisma.JsonValue, key: string): string {
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) return '';
  const value = fields[key];
  return typeof value === 'string' ? value.slice(0, 120) : '';
}

function detailView(row: DetailRow, now: Date): CaseView {
  const latest = row.kybDecisions[0];
  const claim = row.kybDecisions.find((decision) => decision.kind === 'Claim');
  const facts = deriveCase(row.kybDecisions, now);
  const timeline: CaseView['timeline'] = [
    { at: row.createdAt.toISOString(), actor: 'Empresa', text: 'Solicitud KYB registrada.' },
    ...row.auditEvents.map((event) => ({
      at: event.createdAt.toISOString(),
      actor: 'Sistema',
      text: event.action,
    })),
    ...row.kybDecisions.map((decision) => ({
      at: decision.decidedAt.toISOString(),
      actor: 'Revisión interna',
      text: `Decisión: ${KIND_LABEL[decision.kind]}. Estado: ${decision.toStatus}.`,
    })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  if (!latest && row.status === 'Accepted') {
    timeline.push({
      at: row.reviewedAt?.toISOString() ?? row.createdAt.toISOString(),
      actor: 'Sistema',
      text: 'Estado Accepted de intake; no consta aprobación humana KYB.',
    });
    timeline.sort((a, b) => a.at.localeCompare(b.at));
  }
  return {
    id: row.id,
    legalName: row.business.legalName,
    country: row.business.country,
    taxIdLabel: row.business.country === 'PE' ? 'RUC' : 'ID fiscal',
    taxId: maskTaxId(row.business.taxId ?? ''), // Never serialize the full value to a client component.
    sector: row.business.sector ?? 'No declarado',
    foundedYear: row.business.foundedYear ?? 0,
    submittedAt: row.createdAt.toISOString(),
    status: facts.status,
    assignedTo: claim?.actor.email ?? null,
    preparedBy: facts.preparedBy,
    preparedByPersonId: facts.preparedByPersonId,
    representative: {
      name: safeField(row.fields, 'representativeName') || 'No declarado',
      role: safeField(row.fields, 'representativeRelationship') || 'No declarado',
      documentTail: '',
    },
    consentVersion: row.consentVersion ?? 'No registrado',
    evidence: row.evidenceReferences.map((ref) => {
      const source = sourceOf(ref.sourceType);
      return {
        id: ref.id,
        label: ref.kind,
        source,
        // Stored metadata is not proof that an authorized independent verification occurred.
        state: 'Declared',
        detail:
          'Referencia registrada; la verificación independiente no está demostrada por este lector.',
      };
    }),
    checks: row.providerChecks.map((check) => ({
      id: check.id,
      provider: check.providerId,
      checkType: check.checkType,
      result: check.result === 'SyntheticPass' ? 'Prueba sintética' : check.result,
      detail:
        check.providerId === 'sandbox'
          ? 'Solo sandbox; no verifica a la empresa.'
          : 'Resultado registrado por el proveedor.',
    })),
    timeline,
  };
}

function emptyCounts(): Record<CaseStatus, number> {
  return { Received: 0, InReview: 0, NeedsInformation: 0, Approved: 0, Rejected: 0, ReviewDue: 0 };
}

function fixturePage(now: Date, filter: string, query: string, page: number): CasePage {
  const all = fixtureCases(now).sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
  const searched = all.filter((c) =>
    c.legalName.toLocaleLowerCase().includes(query.toLocaleLowerCase()),
  );
  const counts = emptyCounts();
  for (const c of searched) counts[c.status]++;
  const filtered = searched.filter((c) => FILTER_STATUSES[filter]!.includes(c.status));
  return {
    source: 'examples',
    cases: filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    page,
    pageSize: PAGE_SIZE,
    total: filtered.length,
    counts,
    query,
    filter,
  };
}

/** Paginated queue. The SQL derives state from the latest decision, never from the intake projection. */
export async function listCases(
  staff: StaffSession,
  now: Date,
  options: { filter?: string; query?: string; page?: number } = {},
  db: ReaderDb = prisma,
): Promise<CasePage> {
  assertReader(staff);
  const filter = options.filter && FILTER_STATUSES[options.filter] ? options.filter : 'todos';
  const query = (options.query ?? '').trim().slice(0, 100);
  const page = Math.min(1000, Math.max(1, Math.floor(options.page || 1)));
  if (previewEnabled()) return fixturePage(now, filter, query, page);
  if (!databaseReaderEnabled())
    return {
      source: 'unavailable',
      cases: [],
      page,
      pageSize: PAGE_SIZE,
      total: 0,
      counts: emptyCounts(),
      query,
      filter,
    };

  const base = Prisma.sql`
    WITH case_rows AS (
      SELECT s.id, s."createdAt", s."consentVersion", b."legalName", b.country,
             RIGHT(b."taxId", 4) AS "taxTail", b.sector, b."foundedYear",
             assignee.email AS "assignedTo", claim."actorStaffId" AS "preparedBy",
             assignee."personId" AS "preparedByPersonId",
             COALESCE(CASE WHEN d."toStatus" = 'Approved' AND d."expiresAt" <= ${now}
                           THEN 'ReviewDue' ELSE d."toStatus"::text END, 'Received') AS status
        FROM "KybSubmission" s
        JOIN "Business" b ON b.id = s."businessId"
        LEFT JOIN LATERAL (
          SELECT "toStatus", "expiresAt" FROM "KybDecision"
           WHERE "kybSubmissionId" = s.id ORDER BY "decidedAt" DESC, id DESC LIMIT 1
        ) d ON TRUE
        LEFT JOIN LATERAL (
          SELECT "actorStaffId" FROM "KybDecision"
           WHERE "kybSubmissionId" = s.id AND kind = 'Claim'
           ORDER BY "decidedAt" DESC, id DESC LIMIT 1
        ) claim ON TRUE
        LEFT JOIN "StaffMember" assignee ON assignee.id = claim."actorStaffId"
       WHERE b."legalName" ILIKE ${`%${query}%`}
    )`;
  const groups = await sanitizedRead(() =>
    db.$queryRaw<Array<{ status: CaseStatus; count: number }>>(
      Prisma.sql`${base} SELECT status, COUNT(*)::int AS count FROM case_rows GROUP BY status`,
    ),
  );
  const counts = emptyCounts();
  for (const group of groups) if (group.status in counts) counts[group.status] = group.count;
  const total = FILTER_STATUSES[filter]!.reduce((sum, status) => sum + counts[status], 0);
  const rows = await sanitizedRead(() =>
    db.$queryRaw<QueueRow[]>(
      Prisma.sql`${base} SELECT id, "legalName", country, "taxTail", sector, "foundedYear",
                       "createdAt" AS "submittedAt", status, "assignedTo", "preparedBy", "preparedByPersonId", "consentVersion"
                  FROM case_rows WHERE status IN (${Prisma.join(FILTER_STATUSES[filter]!)})
                 ORDER BY "createdAt" ASC, id ASC
                 LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`,
    ),
  );
  return {
    source: 'database',
    cases: rows.map((row) => ({
      id: row.id,
      legalName: row.legalName,
      country: row.country,
      taxIdLabel: row.country === 'PE' ? 'RUC' : 'ID fiscal',
      taxId: row.taxTail ? `••••${row.taxTail}` : '',
      sector: row.sector ?? 'No declarado',
      foundedYear: row.foundedYear ?? 0,
      submittedAt: row.submittedAt.toISOString(),
      status: row.status,
      assignedTo: row.assignedTo,
      preparedBy: row.preparedBy,
      preparedByPersonId: row.preparedByPersonId,
      representative: { name: '', role: '', documentTail: '' },
      consentVersion: row.consentVersion ?? 'No registrado',
      evidence: [],
      checks: [],
      timeline: [],
    })),
    page,
    pageSize: PAGE_SIZE,
    total,
    counts,
    query,
    filter,
  };
}

/** A detail read is audited before its sensitive fields are returned. No raw PII enters the audit event. */
export async function getCase(
  staff: StaffSession,
  id: string,
  now: Date,
  db: ReaderDb = prisma,
): Promise<CaseView | null> {
  assertReader(staff);
  if (previewEnabled()) return fixtureCases(now).find((c) => c.id === id) ?? null;
  if (!databaseReaderEnabled()) return null;
  const row = await sanitizedRead(() =>
    db.kybSubmission.findUnique({ where: { id }, ...detailArgs }),
  );
  if (!row) return null;
  await sanitizedRead(() =>
    db.staffAuditEvent.create({
      data: {
        actorStaffId: staff.id,
        action: 'case.detail.read',
        metadata: { submissionId: id, businessId: row.businessId },
      },
    }),
  );
  return detailView(row, now);
}

/** Business identity list contains no tax number, contact details, or KYB fields. */
export async function listBusinesses(
  staff: StaffSession,
  options: { page?: number; query?: string } = {},
  db: ReaderDb = prisma,
): Promise<BusinessPage> {
  assertReader(staff);
  const page = Math.min(1000, Math.max(1, Math.floor(options.page || 1)));
  const query = (options.query ?? '').trim().slice(0, 100);
  if (previewEnabled()) {
    const all = fixtureCases(new Date()).filter((c) =>
      c.legalName.toLocaleLowerCase().includes(query.toLocaleLowerCase()),
    );
    return {
      source: 'examples',
      businesses: all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((c) => ({
        id: c.id,
        legalName: c.legalName,
        country: c.country,
        createdAt: c.submittedAt,
        submissionCount: 1,
      })),
      page,
      pageSize: PAGE_SIZE,
      total: all.length,
      query,
    };
  }
  if (!databaseReaderEnabled())
    return { source: 'unavailable', businesses: [], page, pageSize: PAGE_SIZE, total: 0, query };
  const where: Prisma.BusinessWhereInput = { legalName: { contains: query, mode: 'insensitive' } };
  const [total, rows] = await sanitizedRead(() =>
    Promise.all([
      db.business.count({ where }),
      db.business.findMany({
        where,
        select: {
          id: true,
          legalName: true,
          country: true,
          createdAt: true,
          _count: { select: { kybSubmissions: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
    ]),
  );
  return {
    source: 'database',
    businesses: rows.map((row) => ({
      id: row.id,
      legalName: row.legalName,
      country: row.country,
      createdAt: row.createdAt.toISOString(),
      submissionCount: row._count.kybSubmissions,
    })),
    page,
    pageSize: PAGE_SIZE,
    total,
    query,
  };
}
