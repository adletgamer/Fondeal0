import { prisma } from '@fondealo/database';
import { Shell } from '@/components/shell';
import { WaitlistFiltersForm, WaitlistStatsView, WaitlistTable } from '@/components/waitlist-view';
import { requireStaff } from '@/lib/auth/staff';
import { adminEnv } from '@/lib/env';
import {
  listWaitlist,
  parseFilters,
  waitlistReaderConfigured,
  waitlistStats,
} from '@/lib/waitlist/reader';

export const dynamic = 'force-dynamic';

function Header() {
  return (
    <>
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-text">
        Crecimiento / Investigación
      </p>
      <h1 className="mt-2 font-brand text-3xl font-semibold tracking-tight sm:text-4xl">
        Lista de espera
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-muted">
        Personas que pidieron acceso anticipado desde fondealo.xyz. No son empresas verificadas ni
        expedientes KYB, y su correo no está verificado.
      </p>
    </>
  );
}

export default async function WaitlistPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const staff = await requireStaff('waitlist.read');
  const filters = parseFilters(await searchParams);
  const env = adminEnv();

  if (!waitlistReaderConfigured()) {
    return (
      <Shell staff={staff} env={env} active="/waitlist">
        <Header />
        <p
          role="status"
          className="mt-7 rounded-2xl border border-line bg-surface-100 p-6 text-sm text-ink-muted"
        >
          La lectura de la lista de espera no está configurada en este entorno.
        </p>
      </Shell>
    );
  }

  let data: [Awaited<ReturnType<typeof waitlistStats>>, Awaited<ReturnType<typeof listWaitlist>>];
  try {
    data = await Promise.all([waitlistStats(staff), listWaitlist(staff, filters)]);
  } catch {
    // Never surface database details (they can contain contact data).
    return (
      <Shell staff={staff} env={env} active="/waitlist">
        <Header />
        <p
          role="alert"
          className="mt-7 rounded-2xl border border-danger-text/40 bg-danger-soft p-6 text-sm text-danger-text"
        >
          No pudimos leer la lista de espera. Inténtalo de nuevo en unos minutos.
        </p>
      </Shell>
    );
  }
  const [stats, list] = data;

  // Contact data was shown: record who looked, never what they searched for.
  await prisma.adminAuthAudit
    .create({
      data: {
        action: 'waitlist.list.viewed',
        metadata: {
          actorStaffId: staff.id,
          page: list.page,
          filtered: list.total !== stats.total,
          searched: !!filters.q,
        },
      },
    })
    .catch(() => undefined);

  return (
    <Shell staff={staff} env={env} active="/waitlist">
      <Header />
      <WaitlistStatsView stats={stats} />
      <WaitlistFiltersForm filters={filters} />
      <WaitlistTable {...list} filters={filters} />
    </Shell>
  );
}
