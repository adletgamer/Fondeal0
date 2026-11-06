import Link from 'next/link';
import { cn } from '@fondealo/ui';
import type { CaseView } from '@/lib/cases';
import type { CasePage } from '@/lib/data';
import { ageLabel, maskTaxId } from '@/lib/format';
import { STATUS_LABEL } from '@/lib/kyb/states';
import type { CaseStatus } from '@/lib/kyb/types';
import { StatusChip } from './status-chip';

export const FILTERS: { id: string; label: string; match: (s: CaseStatus) => boolean }[] = [
  { id: 'todos', label: 'Todos', match: () => true },
  {
    id: 'por-revisar',
    label: 'Por revisar',
    match: (s) => s === 'Received' || s === 'InReview' || s === 'ReviewDue',
  },
  { id: 'falta-informacion', label: 'Falta información', match: (s) => s === 'NeedsInformation' },
  { id: 'aprobados', label: 'Aprobados', match: (s) => s === 'Approved' },
  { id: 'rechazados', label: 'Rechazados', match: (s) => s === 'Rejected' },
];

/** The review queue: oldest first, so nothing waits behind newer cases. */
export function CaseQueue({
  cases,
  filter,
  now,
  pageData,
}: {
  cases: CaseView[];
  filter: string;
  now: Date;
  pageData?: CasePage;
}) {
  const active = FILTERS.find((f) => f.id === filter) ?? FILTERS[0]!;
  const rows = pageData ? cases : cases.filter((c) => active.match(c.status));
  const unassigned = cases.filter((c) => !c.assignedTo).length;
  const search = pageData?.query ?? '';
  const hrefFor = (nextFilter: string, page = 1) => {
    const params = new URLSearchParams();
    if (nextFilter !== 'todos') params.set('estado', nextFilter);
    if (search) params.set('q', search);
    if (page > 1) params.set('pagina', String(page));
    return `/${params.size ? `?${params.toString()}` : ''}`;
  };

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-text">
            Operaciones / KYB
          </p>
          <h1 className="mt-2 font-brand text-3xl font-semibold tracking-tight sm:text-4xl">
            Cola de revisión
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-muted">
            Solicitudes de empresas, de la más antigua a la más reciente. La revisión KYB no
            autoriza financiamiento por sí sola.
          </p>
        </div>
        {pageData?.source === 'unavailable' ? null : (
          <div className="flex items-baseline gap-3 rounded-2xl border border-line bg-surface-100 px-4 py-3">
            <span className="font-brand text-2xl font-semibold">{unassigned}</span>
            <span className="text-xs text-ink-muted">
              sin asignar{pageData ? ' en esta página' : ''}
            </span>
          </div>
        )}
      </div>

      {pageData ? (
        <form method="get" action="/" className="mt-6 flex flex-wrap gap-2">
          {active.id !== 'todos' ? <input type="hidden" name="estado" value={active.id} /> : null}
          <label htmlFor="kyb-search" className="sr-only">
            Buscar empresa
          </label>
          <input
            id="kyb-search"
            name="q"
            type="search"
            defaultValue={search}
            maxLength={100}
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
      ) : null}

      <nav aria-label="Filtrar por estado" className="mt-8 flex flex-wrap gap-2">
        {FILTERS.map((f) => {
          const n = pageData
            ? (Object.entries(pageData.counts) as [CaseStatus, number][]).reduce(
                (sum, [status, count]) => sum + (f.match(status) ? count : 0),
                0,
              )
            : cases.filter((c) => f.match(c.status)).length;
          const on = f.id === active.id;
          return (
            <Link
              key={f.id}
              href={hrefFor(f.id)}
              aria-current={on ? 'page' : undefined}
              className={cn(
                'inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors',
                on
                  ? 'border-brand-line bg-brand-soft text-brand-text'
                  : 'border-line bg-surface-100 text-ink-muted hover:border-line-strong hover:text-ink',
              )}
            >
              {f.label}
              <span className="text-ink-muted">{n}</span>
            </Link>
          );
        })}
      </nav>

      {pageData?.source === 'unavailable' ? (
        <p
          role="status"
          className="mt-6 rounded-2xl border border-line bg-surface-100 p-6 text-sm text-ink-muted"
        >
          La lectura de expedientes reales no está habilitada en este entorno.
        </p>
      ) : null}

      {pageData?.source === 'unavailable' ? null : rows.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-line bg-surface-100 px-6 py-12 text-center text-ink-muted">
          No hay casos en “{active.label}”.
        </p>
      ) : (
        <>
          <div className="mt-6 grid gap-3 lg:hidden">
            {rows.map((c) => (
              <Link
                key={c.id}
                href={`/cases/${c.id}`}
                className="block rounded-2xl border border-line bg-surface-100 p-4 transition-colors hover:border-brand-line hover:bg-surface-200/50"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 text-sm font-semibold leading-snug">{c.legalName}</p>
                  <StatusChip status={c.status} />
                </div>
                <p className="mt-2 font-mono text-xs text-ink-muted">
                  {c.taxIdLabel} {maskTaxId(c.taxId)}
                </p>
                <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-3 text-xs text-ink-muted">
                  <span>Recibido {ageLabel(c.submittedAt, now)}</span>
                  <span>{c.assignedTo ?? 'Sin asignar'} →</span>
                </div>
              </Link>
            ))}
          </div>
          <div className="mt-6 hidden overflow-x-auto rounded-2xl border border-line bg-surface-100 lg:block">
            <table className="w-full min-w-[640px] text-left text-sm">
              <caption className="sr-only">Casos de revisión KYB</caption>
              <thead className="text-[13px] text-ink-muted">
                <tr>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Empresa
                  </th>
                  <th scope="col" className="px-3 py-3 font-medium">
                    Número tributario
                  </th>
                  <th scope="col" className="px-3 py-3 font-medium">
                    Recibido
                  </th>
                  <th scope="col" className="px-3 py-3 font-medium">
                    Estado
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Asignado
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id} className="border-t border-line hover:bg-surface-200/40">
                    <th scope="row" className="px-5 py-3.5 font-medium">
                      <Link
                        href={`/cases/${c.id}`}
                        className="inline-flex min-h-11 items-center underline-offset-4 hover:underline"
                      >
                        {c.legalName}
                        <span className="sr-only">, {STATUS_LABEL[c.status]}</span>
                      </Link>
                    </th>
                    <td className="px-3 py-3.5 text-ink-muted">
                      {c.taxIdLabel} {maskTaxId(c.taxId)}
                    </td>
                    <td className="px-3 py-3.5 text-ink-muted">{ageLabel(c.submittedAt, now)}</td>
                    <td className="px-3 py-3.5">
                      <StatusChip status={c.status} />
                    </td>
                    <td className="px-5 py-3.5 text-ink-muted">{c.assignedTo ?? 'Sin asignar'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {pageData && pageData.total > 0 ? (
        <nav
          aria-label="Páginas de expedientes"
          className="mt-6 flex items-center justify-between gap-3 text-sm text-ink-muted"
        >
          <span>
            {pageData.total} solicitudes · página {pageData.page} de{' '}
            {Math.max(1, Math.ceil(pageData.total / pageData.pageSize))}
          </span>
          <div className="flex gap-2">
            {pageData.page > 1 ? (
              <Link
                href={hrefFor(active.id, pageData.page - 1)}
                className="rounded-lg border border-line px-3 py-2"
              >
                Anterior
              </Link>
            ) : null}
            {pageData.page * pageData.pageSize < pageData.total ? (
              <Link
                href={hrefFor(active.id, pageData.page + 1)}
                className="rounded-lg border border-line px-3 py-2"
              >
                Siguiente
              </Link>
            ) : null}
          </div>
        </nav>
      ) : null}
    </div>
  );
}
