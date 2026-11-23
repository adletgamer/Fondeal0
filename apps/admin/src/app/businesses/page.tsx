import Link from 'next/link';
import { Shell } from '@/components/shell';
import { requireStaff } from '@/lib/auth/staff';
import { listBusinesses } from '@/lib/data';
import { adminEnv } from '@/lib/env';

export const dynamic = 'force-dynamic';

export default async function BusinessesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; pagina?: string }>;
}) {
  const staff = await requireStaff('case.read');
  const { q, pagina } = await searchParams;
  const result = await listBusinesses(staff, { query: q, page: Number(pagina) });
  const hrefFor = (page: number) => {
    const params = new URLSearchParams();
    if (result.query) params.set('q', result.query);
    if (page > 1) params.set('pagina', String(page));
    return `/businesses${params.size ? `?${params.toString()}` : ''}`;
  };
  return (
    <Shell staff={staff} env={adminEnv()} active="/businesses">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-text">
        Operaciones / Empresas
      </p>
      <h1 className="mt-2 font-brand text-3xl font-semibold tracking-tight sm:text-4xl">
        Empresas registradas
      </h1>
      <p className="mt-2 text-sm text-ink-muted">
        Registro empresarial y número de solicitudes. Una cuenta registrada no equivale a KYB
        aprobado.
      </p>
      <form action="/businesses" method="get" className="mt-7 flex flex-wrap gap-2">
        <label htmlFor="business-search" className="sr-only">
          Buscar empresa
        </label>
        <input
          id="business-search"
          name="q"
          type="search"
          maxLength={100}
          defaultValue={result.query}
          placeholder="Buscar por razón social"
          className="min-h-11 flex-1 rounded-xl border border-line bg-surface-100 px-4 text-sm"
        />
        <button
          type="submit"
          className="min-h-11 rounded-xl border border-brand-line px-5 text-sm font-medium text-brand-text"
        >
          Buscar
        </button>
      </form>
      {result.source !== 'unavailable' ? (
        <p className="mt-6 text-sm text-ink-muted">{result.total} empresas</p>
      ) : null}
      {result.source === 'unavailable' ? (
        <p
          role="status"
          className="mt-4 rounded-2xl border border-line bg-surface-100 p-6 text-sm text-ink-muted"
        >
          La lectura de empresas reales no está habilitada en este entorno.
        </p>
      ) : null}
      <ul className="mt-3 divide-y divide-line rounded-2xl border border-line bg-surface-100">
        {result.businesses.map((business) => (
          <li
            key={business.id}
            className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 text-sm"
          >
            <span className="font-medium">{business.legalName}</span>
            <span className="text-ink-muted">
              {business.country} · {business.submissionCount} solicitudes KYB
            </span>
          </li>
        ))}
      </ul>
      {result.source !== 'unavailable' && result.total === 0 ? (
        <p className="mt-5 text-sm text-ink-muted">No hay empresas para esta búsqueda.</p>
      ) : null}
      {result.total > result.pageSize ? (
        <nav
          aria-label="Páginas de empresas"
          className="mt-5 flex items-center justify-between text-sm"
        >
          <span>
            Página {result.page} de {Math.ceil(result.total / result.pageSize)}
          </span>
          <div className="flex gap-2">
            {result.page > 1 ? <Link href={hrefFor(result.page - 1)}>Anterior</Link> : null}
            {result.page * result.pageSize < result.total ? (
              <Link href={hrefFor(result.page + 1)}>Siguiente</Link>
            ) : null}
          </div>
        </nav>
      ) : null}
    </Shell>
  );
}
