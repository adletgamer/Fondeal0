import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Database from '@fondealo/database';

const db = vi.hoisted(() => ({
  query: vi.fn(),
  findUnique: vi.fn(),
  audit: vi.fn(),
  businessCount: vi.fn(),
  businessFindMany: vi.fn(),
}));
vi.mock('@fondealo/database', async (original) => ({
  ...(await original<typeof Database>()),
  prisma: {
    $queryRaw: db.query,
    kybSubmission: { findUnique: db.findUnique },
    staffAuditEvent: { create: db.audit },
    business: { count: db.businessCount, findMany: db.businessFindMany },
  },
}));

const { getCase, listCases, listBusinesses } = await import('./data');
const now = new Date('2026-11-06T15:00:00Z');
const staff = {
  id: 'staff-1',
  personId: 'person-1',
  name: 'Revisora',
  roles: ['Reviewer'] as const,
  status: 'Active' as const,
  preview: false,
};

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('ADMIN_ENV', 'testnet');
  vi.stubEnv('ADMIN_PREVIEW_FIXTURES', '0');
  vi.stubEnv('ADMIN_KYB_DATA_SOURCE', '');
  vi.stubEnv('ADMIN_AUTH_ENV', 'isolated-neon-qa');
  vi.stubEnv('VERCEL_ENV', '');
  db.query.mockReset();
  db.findUnique.mockReset();
  db.audit.mockReset();
  db.businessCount.mockReset();
  db.businessFindMany.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

const PROD_HOST = 'ep-prod-example-a1b2c3d4.c-10.us-east-1.aws.neon.tech';
const PROD_POOLED = 'ep-prod-example-a1b2c3d4-pooler.c-10.us-east-1.aws.neon.tech';

/** A correctly configured Vercel Production Admin (ADR-0017), with overrides. */
function stubHostedProduction(over: Record<string, string> = {}) {
  const env: Record<string, string> = {
    NODE_ENV: 'production',
    VERCEL_ENV: 'production',
    ADMIN_ENV: 'production',
    ADMIN_AUTH_ENV: '',
    ADMIN_KYB_DATA_SOURCE: 'database',
    ADMIN_AUTH_URL: 'https://admin.example.org',
    ADMIN_DATABASE_HOST: PROD_HOST,
    DATABASE_URL: `postgresql://fondealo_admin:x@${PROD_POOLED}/neondb`,
    DATABASE_URL_UNPOOLED: `postgresql://fondealo_admin:x@${PROD_HOST}/neondb`,
    ...over,
  };
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
}

describe('KYB case reader', () => {
  it('returns no real cases unless database access is explicitly enabled', async () => {
    expect(await listCases(staff, now)).toMatchObject({ source: 'unavailable', cases: [] });
    expect(await getCase(staff, 'case-1', now)).toBeNull();
    expect(db.query).not.toHaveBeenCalled();
  });

  it('never opens the database reader in Vercel Preview', async () => {
    vi.stubEnv('ADMIN_KYB_DATA_SOURCE', 'database');
    vi.stubEnv('VERCEL_ENV', 'preview');
    stubHostedProduction({ VERCEL_ENV: 'preview' });
    expect(await listCases(staff, now)).toMatchObject({ source: 'unavailable', cases: [] });
    expect(db.query).not.toHaveBeenCalled();
  });

  it('keeps the isolated opt-in closed on Vercel Preview', async () => {
    vi.stubEnv('ADMIN_KYB_DATA_SOURCE', 'database');
    vi.stubEnv('ADMIN_AUTH_ENV', 'isolated-neon-qa');
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('VERCEL_ENV', 'preview');
    expect(await listCases(staff, now)).toMatchObject({ source: 'unavailable', cases: [] });
    expect(db.query).not.toHaveBeenCalled();
  });

  it('opens the reader on Vercel Production only against the pinned database and role', async () => {
    stubHostedProduction();
    db.query.mockResolvedValue([]);
    expect(await listCases(staff, now)).toMatchObject({ source: 'database', total: 0 });
    expect(db.query).toHaveBeenCalled();
  });

  it.each([
    ['the opt-in is missing', { ADMIN_KYB_DATA_SOURCE: '' }],
    ['an operator mode is set', { ADMIN_AUTH_ENV: 'isolated-neon-qa' }],
    ['the origin is not public https', { ADMIN_AUTH_URL: 'http://localhost:3001' }],
    ['the database pin is missing', { ADMIN_DATABASE_HOST: '' }],
    [
      'it connects as the database owner',
      {
        DATABASE_URL: `postgresql://neondb_owner:x@${PROD_POOLED}/neondb`,
        DATABASE_URL_UNPOOLED: `postgresql://neondb_owner:x@${PROD_HOST}/neondb`,
      },
    ],
    [
      'it points at the preview database',
      {
        ADMIN_DATABASE_HOST: 'ep-frosty-king-bbse6niq.c-15.us-east-1.aws.neon.tech',
        DATABASE_URL:
          'postgresql://fondealo_admin:x@ep-frosty-king-bbse6niq-pooler.c-15.us-east-1.aws.neon.tech/neondb',
        DATABASE_URL_UNPOOLED:
          'postgresql://fondealo_admin:x@ep-frosty-king-bbse6niq.c-15.us-east-1.aws.neon.tech/neondb',
      },
    ],
  ])('keeps the production reader closed when %s', async (_why, over) => {
    stubHostedProduction(over);
    expect(await listCases(staff, now)).toMatchObject({ source: 'unavailable', cases: [] });
    expect(await getCase(staff, 'case-1', now)).toBeNull();
    expect(db.query).not.toHaveBeenCalled();
    expect(db.findUnique).not.toHaveBeenCalled();
  });

  it('denies a staff manager without case.read before accessing any data', async () => {
    await expect(listCases({ ...staff, roles: ['Admin'] }, now)).rejects.toThrow('Forbidden');
    await expect(getCase({ ...staff, roles: ['Admin'] }, 'case-1', now)).rejects.toThrow(
      'Forbidden',
    );
    await expect(listBusinesses({ ...staff, roles: ['Admin'] })).rejects.toThrow('Forbidden');
    expect(db.query).not.toHaveBeenCalled();
  });

  it('lists businesses without tax numbers or contact fields', async () => {
    vi.stubEnv('ADMIN_KYB_DATA_SOURCE', 'database');
    db.businessCount.mockResolvedValue(1);
    db.businessFindMany.mockResolvedValue([
      {
        id: 'business-1',
        legalName: 'Empresa Uno',
        country: 'PE',
        createdAt: now,
        _count: { kybSubmissions: 1 },
      },
    ]);
    const result = await listBusinesses(staff, { query: 'Empresa' });
    expect(result).toMatchObject({
      total: 1,
      businesses: [{ legalName: 'Empresa Uno', submissionCount: 1 }],
    });
    expect(db.businessFindMany.mock.calls[0]?.[0]?.select).not.toHaveProperty('taxId');
  });

  it('serves only labelled example cases in fixture mode', async () => {
    vi.stubEnv('ADMIN_PREVIEW_FIXTURES', '1');
    const result = await listCases(staff, now, { filter: 'aprobados' });
    expect(result.cases.length).toBeGreaterThan(0);
    expect(result.source).toBe('examples');
    expect(result.cases.every((c) => c.status === 'Approved')).toBe(true);
    expect(await getCase(staff, 'case-qori', now)).toMatchObject({ status: 'Approved' });
    expect(db.query).not.toHaveBeenCalled();
  });

  it('pages and filters database rows with masked tax IDs', async () => {
    vi.stubEnv('ADMIN_KYB_DATA_SOURCE', 'database');
    db.query.mockResolvedValueOnce([{ status: 'Received', count: 26 }]).mockResolvedValueOnce([
      {
        id: 'case-1',
        legalName: 'Empresa Uno',
        country: 'PE',
        taxTail: '5678',
        sector: null,
        foundedYear: null,
        submittedAt: now,
        status: 'Received',
        assignedTo: null,
        preparedBy: null,
        preparedByPersonId: null,
        consentVersion: null,
      },
    ]);
    const result = await listCases(staff, now, {
      filter: 'por-revisar',
      query: ' Empresa ',
      page: 2,
    });
    expect(result).toMatchObject({
      source: 'database',
      page: 2,
      pageSize: 25,
      total: 26,
      query: 'Empresa',
    });
    expect(result.cases[0]).toMatchObject({ id: 'case-1', taxId: '••••5678', status: 'Received' });
    expect(db.query).toHaveBeenCalledTimes(2);
  });

  it('does not treat intake Accepted or synthetic checks as independently verified', async () => {
    vi.stubEnv('ADMIN_KYB_DATA_SOURCE', 'database');
    db.findUnique.mockResolvedValue({
      id: 'case-1',
      businessId: 'business-1',
      status: 'Accepted',
      createdAt: now,
      reviewedAt: now,
      consentVersion: 'v1',
      fields: {
        representativeName: 'Persona de prueba',
        representativeRelationship: 'Titular',
        commitmentSalt: 'must-not-leak',
      },
      business: {
        legalName: 'Empresa Uno',
        country: 'PE',
        taxId: '20612345678',
        sector: null,
        foundedYear: null,
      },
      evidenceReferences: [
        { id: 'e-1', kind: 'tax-id', sourceType: 'self-declared', status: 'Verified' },
        { id: 'e-2', kind: 'registry', sourceType: 'official-registry', status: 'Verified' },
      ],
      providerChecks: [
        {
          id: 'p-1',
          providerId: 'sandbox',
          checkType: 'Formato',
          result: 'SyntheticPass',
          evidenceReferenceId: 'e-1',
        },
        {
          id: 'p-2',
          providerId: 'unknown',
          checkType: 'Registry',
          result: 'Verified',
          evidenceReferenceId: 'e-2',
        },
      ],
      kybDecisions: [],
      auditEvents: [],
    });
    db.audit.mockResolvedValue({ id: 'audit-1' });
    const detail = await getCase(staff, 'case-1', now);
    expect(detail).toMatchObject({ status: 'Received', taxId: '206••••5678' });
    expect(detail?.evidence[0]).toMatchObject({ source: 'declared-only', state: 'Declared' });
    expect(detail?.evidence[1]).toMatchObject({ source: 'official-registry', state: 'Declared' });
    expect(detail?.checks[0]?.result).toBe('Prueba sintética');
    expect(JSON.stringify(detail)).not.toContain('20612345678');
    expect(JSON.stringify(detail)).not.toContain('must-not-leak');
    expect(db.audit).toHaveBeenCalledWith({
      data: {
        actorStaffId: 'staff-1',
        action: 'case.detail.read',
        metadata: { submissionId: 'case-1', businessId: 'business-1' },
      },
    });
  });

  it('fails closed when the sensitive-read audit cannot be written', async () => {
    vi.stubEnv('ADMIN_KYB_DATA_SOURCE', 'database');
    db.findUnique.mockResolvedValue({ id: 'case-1', businessId: 'business-1' });
    db.audit.mockRejectedValue(new Error('audit unavailable'));
    await expect(getCase(staff, 'case-1', now)).rejects.toThrow('KYB_READ_UNAVAILABLE');
  });

  it('does not forward database error details to the Admin response', async () => {
    vi.stubEnv('ADMIN_KYB_DATA_SOURCE', 'database');
    db.query.mockRejectedValue(new Error('rejected row contains private KYB fields'));
    await expect(listCases(staff, now)).rejects.toThrow('KYB_READ_UNAVAILABLE');
  });
});
