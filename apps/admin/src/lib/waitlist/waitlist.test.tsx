import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Database from '@fondealo/database';

const db = vi.hoisted(() => ({
  count: vi.fn(),
  findMany: vi.fn(),
  findUnique: vi.fn(),
  groupBy: vi.fn(),
  emailGroupBy: vi.fn(),
  emailCount: vi.fn(),
  queryRaw: vi.fn(),
  constructed: [] as unknown[],
}));

vi.mock('server-only', () => ({}));
vi.mock('@fondealo/database', async (importOriginal) => {
  const actual = await importOriginal<typeof Database>();
  class PrismaClient {
    constructor(options: unknown) {
      db.constructed.push(options);
    }
    waitlistEntry = {
      count: db.count,
      findMany: db.findMany,
      findUnique: db.findUnique,
      groupBy: db.groupBy,
    };
    waitlistEmail = { groupBy: db.emailGroupBy, count: db.emailCount };
    $queryRaw = db.queryRaw;
  }
  return { ...actual, PrismaClient };
});

const { GRANTS, can } = await import('../kyb/authz');
const reader = await import('./reader');
const { WaitlistStatsView, WaitlistTable, hrefForPage } =
  await import('@/components/waitlist-view');

const owner = { id: 's1', personId: 'p1', roles: ['Owner'] as const, status: 'Active' as const };
const others = (['Reviewer', 'Approver', 'Admin'] as const).map((role) => ({
  id: `s-${role}`,
  personId: `p-${role}`,
  roles: [role],
  status: 'Active' as const,
}));

beforeEach(() => {
  vi.stubEnv('WAITLIST_DATABASE_URL', 'postgresql://reader@ep-x.neon.tech/neondb');
  db.count.mockResolvedValue(0);
  db.findMany.mockResolvedValue([]);
  db.groupBy.mockResolvedValue([]);
  db.emailGroupBy.mockResolvedValue([]);
  db.emailCount.mockResolvedValue(0);
  db.queryRaw.mockResolvedValue([]);
});

describe('waitlist permission', () => {
  it('belongs to Owners only, not to case reviewers, approvers or admins', () => {
    expect(can(owner, 'waitlist.read')).toBe(true);
    for (const staff of others) expect(can(staff, 'waitlist.read')).toBe(false);
    expect(GRANTS.Reviewer).not.toContain('waitlist.read');
  });

  it('is refused for suspended Owners', () => {
    expect(can({ ...owner, status: 'Suspended' }, 'waitlist.read')).toBe(false);
  });

  it('is re-checked by every reader function, before any query', async () => {
    const filters = reader.parseFilters({});
    for (const staff of others) {
      await expect(reader.listWaitlist(staff, filters)).rejects.toBeInstanceOf(
        reader.WaitlistForbidden,
      );
      await expect(reader.waitlistStats(staff)).rejects.toBeInstanceOf(reader.WaitlistForbidden);
      await expect(reader.getWaitlistEntry(staff, 'cabc1234567890')).rejects.toBeInstanceOf(
        reader.WaitlistForbidden,
      );
    }
    expect(db.count).not.toHaveBeenCalled();
    expect(db.findUnique).not.toHaveBeenCalled();
  });

  it('reports a missing connection instead of falling back to the Admin database', async () => {
    vi.stubEnv('WAITLIST_DATABASE_URL', '');
    expect(reader.waitlistReaderConfigured()).toBe(false);
  });
});

describe('waitlist filters', () => {
  it('keeps only known values from the query string', () => {
    expect(
      reader.parseFilters({
        q: '  ana  ',
        profile: 'Mype',
        country: 'Atlantis',
        interview: 'maybe',
        from: '2026-11-01',
        to: '01/11/2026',
        page: '-3',
      }),
    ).toEqual({
      q: 'ana',
      profile: 'Mype',
      country: null,
      interview: null,
      from: '2026-11-01',
      to: null,
      page: 1,
    });
  });

  it('builds a case-insensitive search over name, email and company plus filters', () => {
    const where = reader.whereFor(
      reader.parseFilters({ q: 'kall', country: 'Peru', interview: 'yes', to: '2026-11-08' }),
    );
    expect(where).toEqual({
      AND: [
        {
          OR: [
            { fullName: { contains: 'kall', mode: 'insensitive' } },
            { email: { contains: 'kall', mode: 'insensitive' } },
            { companyName: { contains: 'kall', mode: 'insensitive' } },
          ],
        },
        { country: 'Peru' },
        { interviewOptIn: true },
        { createdAt: { lt: new Date('2026-11-09T00:00:00.000Z') } },
      ],
    });
  });

  it('keeps every filter when paging', () => {
    expect(
      hrefForPage(reader.parseFilters({ q: 'a b', profile: 'Funder', interview: 'no' }), 3),
    ).toBe('/waitlist?q=a+b&profile=Funder&interview=no&page=3');
  });
});

describe('waitlist reader', () => {
  it('pages on the server, most recent first, and never selects the IP hash', async () => {
    db.count.mockResolvedValue(60);
    const result = await reader.listWaitlist(owner, reader.parseFilters({ page: '9' }));
    expect(result).toMatchObject({ total: 60, page: 3, pages: 3 });
    const args = db.findMany.mock.calls[0]![0];
    expect(args).toMatchObject({
      skip: 50,
      take: 25,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    expect(Object.keys(args.select)).not.toContain('ipHash');
    expect(db.constructed.at(-1)).toMatchObject({
      datasourceUrl: 'postgresql://reader@ep-x.neon.tech/neondb',
    });
  });

  it('aggregates real counts, including legacy rows without an email', async () => {
    db.count.mockResolvedValueOnce(10).mockResolvedValueOnce(3).mockResolvedValueOnce(4);
    db.groupBy
      .mockResolvedValueOnce([{ profile: 'Mype', _count: { _all: 10 } }])
      .mockResolvedValueOnce([{ country: 'Peru', _count: { _all: 10 } }]);
    db.emailGroupBy.mockResolvedValue([
      { status: 'Sent', _count: { _all: 5 } },
      { status: 'Delivered', _count: { _all: 3 } },
    ]);
    db.emailCount.mockResolvedValue(8);
    db.queryRaw.mockResolvedValue([{ week: new Date('2026-11-02T00:00:00Z'), count: 3 }]);
    expect(await reader.waitlistStats(owner, new Date('2026-11-08T12:00:00Z'))).toEqual({
      total: 10,
      last7Days: 3,
      interviewOptIns: 4,
      byProfile: { Mype: 10 },
      byCountry: { Peru: 10 },
      byEmailStatus: { Sent: 5, Delivered: 3, None: 2 },
      weekly: [{ week: '2026-11-02', count: 3 }],
    });
  });

  it('rejects malformed ids without querying', async () => {
    expect(await reader.getWaitlistEntry(owner, '../etc')).toBeNull();
    expect(db.findUnique).not.toHaveBeenCalled();
  });

  it('surfaces database failures to the page (which shows a generic error)', async () => {
    db.count.mockRejectedValue(new Error('connect ECONNREFUSED'));
    await expect(reader.listWaitlist(owner, reader.parseFilters({}))).rejects.toThrow();
  });
});

describe('waitlist views', () => {
  const filters = reader.parseFilters({});
  const row = {
    id: 'c1',
    fullName: 'María Ñañez',
    email: 'maria@example.com',
    companyName: 'Kallpa Labs',
    profile: 'Mype' as const,
    country: 'Peru' as const,
    interviewOptIn: true,
    createdAt: new Date('2026-11-08T13:43:00Z'),
    welcomeEmail: { status: 'Sent' as const },
  };

  it('shows an empty state that distinguishes no data from no matches', () => {
    const empty = renderToStaticMarkup(
      <WaitlistTable rows={[]} total={0} page={1} pages={1} filters={filters} />,
    );
    expect(empty).toContain('Todavía no hay registros');
    const noMatch = renderToStaticMarkup(
      <WaitlistTable
        rows={[]}
        total={0}
        page={1}
        pages={1}
        filters={reader.parseFilters({ q: 'zzz' })}
      />,
    );
    expect(noMatch).toContain('Ningún registro coincide');
  });

  it('lists name, email, company, profile, country, date, interview and email status', () => {
    const html = renderToStaticMarkup(
      <WaitlistTable rows={[row]} total={1} page={1} pages={1} filters={filters} />,
    );
    for (const text of ['María Ñañez', 'maria@example.com', 'Kallpa Labs', 'MYPE', 'Perú', 'Sí']) {
      expect(html).toContain(text);
    }
    expect(html).toContain('href="/waitlist/c1"');
    // Provider acceptance is never shown as delivery.
    expect(html).toContain('Aceptado por el proveedor');
    expect(html).not.toContain('Entregado');
  });

  it('labels legacy rows without a name instead of guessing one', () => {
    const html = renderToStaticMarkup(
      <WaitlistTable
        rows={[{ ...row, fullName: null, welcomeEmail: null }]}
        total={1}
        page={1}
        pages={1}
        filters={filters}
      />,
    );
    expect(html).toContain('Sin nombre (registro anterior)');
    expect(html).toContain('Sin correo (registro anterior)');
  });

  it('renders the metrics it is given, with nothing invented', () => {
    const html = renderToStaticMarkup(
      <WaitlistStatsView
        stats={{
          total: 0,
          last7Days: 0,
          interviewOptIns: 0,
          byProfile: {},
          byCountry: {},
          byEmailStatus: {},
          weekly: [],
        }}
      />,
    );
    expect(html).toContain('Contactos registrados');
    expect(html).toContain('Sin datos todavía.');
    expect(html).toContain('Sin registros en las últimas ocho semanas.');
  });
});
