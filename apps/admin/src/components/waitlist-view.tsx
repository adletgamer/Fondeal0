import Link from 'next/link';
import { Badge } from '@fondealo/ui';
import type { WaitlistCountry, WaitlistEmailStatus, WaitlistProfile } from '@fondealo/database';
import { COUNTRY_LABEL, EMAIL_STATUS_LABEL, PROFILE_LABEL } from '@/lib/waitlist/labels';
import type { WaitlistFilters, WaitlistRow, WaitlistStats } from '@/lib/waitlist/reader';

const dateFmt = new Intl.DateTimeFormat('es-PE', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'America/Lima',
});

export const formatDate = (d: Date) => dateFmt.format(d);

const EMAIL_VARIANT: Record<WaitlistEmailStatus | 'None', 'brand' | 'info' | 'danger' | 'neutral'> =
  {
    Delivered: 'brand',
    Sent: 'info',
    Pending: 'neutral',
    Failed: 'danger',
    Bounced: 'danger',
    None: 'neutral',
  };

export function EmailStatusBadge({ status }: { status: WaitlistEmailStatus | null | undefined }) {
  const key = status ?? 'None';
  return <Badge variant={EMAIL_VARIANT[key]}>{EMAIL_STATUS_LABEL[key]}</Badge>;
}

function Metric({ label, value, note }: { label: string; value: number; note?: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface-100 p-5">
      <p className="text-[13px] text-ink-muted">{label}</p>
      <p className="mt-2 font-brand text-3xl font-semibold tabular-nums tracking-tight">{value}</p>
      {note ? <p className="mt-1 text-xs text-ink-faint">{note}</p> : null}
    </div>
  );
}

function Breakdown<K extends string>({
  title,
  counts,
  labels,
  total,
}: {
  title: string;
  counts: Partial<Record<K, number>>;
  labels: Record<K, string>;
  total: number;
}) {
  const entries = (Object.entries(counts) as [K, number][]).sort((a, b) => b[1] - a[1]);
  return (
    <section className="rounded-2xl border border-line bg-surface-100 p-5">
      <h2 className="text-sm font-semibold">{title}</h2>
      {entries.length === 0 ? (
        <p className="mt-3 text-sm text-ink-muted">Sin datos todavía.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {entries.map(([key, count]) => (
            <li key={key} className="text-sm">
              <div className="flex justify-between gap-3">
                <span>{labels[key]}</span>
                <span className="tabular-nums text-ink-muted">{count}</span>
              </div>
              <div className="mt-1.5 h-1.5 rounded-full bg-surface-200" aria-hidden>
                <div
                  className="h-1.5 rounded-full bg-brand-fill"
                  style={{ width: `${total ? Math.max(4, (count / total) * 100) : 0}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Trend({ weekly }: { weekly: WaitlistStats['weekly'] }) {
  const max = Math.max(1, ...weekly.map((w) => w.count));
  return (
    <section className="rounded-2xl border border-line bg-surface-100 p-5">
      <h2 className="text-sm font-semibold">Registros por semana (últimas 8)</h2>
      {weekly.length === 0 ? (
        <p className="mt-3 text-sm text-ink-muted">Sin registros en las últimas ocho semanas.</p>
      ) : (
        <ol className="mt-4 flex h-32 items-end gap-2" aria-label="Registros por semana">
          {weekly.map((w) => (
            <li key={w.week} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-xs tabular-nums text-ink-muted">{w.count}</span>
              <span
                className="w-full rounded-t-md bg-brand-fill/80"
                style={{ height: `${Math.max(6, (w.count / max) * 88)}px` }}
                aria-hidden
              />
              <span className="text-[10px] text-ink-faint">{w.week.slice(5)}</span>
              <span className="sr-only">
                Semana del {w.week}: {w.count} registros
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function WaitlistStatsView({ stats }: { stats: WaitlistStats }) {
  return (
    <div className="mt-7 space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <Metric label="Contactos registrados" value={stats.total} />
        <Metric label="Nuevos en 7 días" value={stats.last7Days} />
        <Metric
          label="Aceptan entrevista"
          value={stats.interviewOptIns}
          note="Solo con consentimiento explícito"
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Trend weekly={stats.weekly} />
        <Breakdown
          title="Correo de bienvenida"
          counts={stats.byEmailStatus}
          labels={EMAIL_STATUS_LABEL}
          total={stats.total}
        />
        <Breakdown
          title="Perfil"
          counts={stats.byProfile}
          labels={PROFILE_LABEL}
          total={stats.total}
        />
        <Breakdown
          title="País de constitución"
          counts={stats.byCountry}
          labels={COUNTRY_LABEL}
          total={stats.total}
        />
      </div>
    </div>
  );
}

const input =
  'min-h-11 rounded-xl border border-line bg-surface-100 px-3 text-sm text-ink focus-visible:ring-2 focus-visible:ring-focus-ring';

export function WaitlistFiltersForm({ filters }: { filters: WaitlistFilters }) {
  return (
    <form
      action="/waitlist"
      method="get"
      role="search"
      aria-label="Filtrar la lista de espera"
      className="mt-8 grid gap-3 rounded-2xl border border-line bg-surface-100/60 p-4 sm:grid-cols-2 lg:grid-cols-6"
    >
      <label className="grid gap-1 text-xs text-ink-muted lg:col-span-2">
        Buscar
        <input
          name="q"
          type="search"
          maxLength={100}
          defaultValue={filters.q}
          placeholder="Nombre, empresa o correo"
          className={input}
        />
      </label>
      <label className="grid gap-1 text-xs text-ink-muted">
        Perfil
        <select name="profile" defaultValue={filters.profile ?? ''} className={input}>
          <option value="">Todos</option>
          {(Object.keys(PROFILE_LABEL) as WaitlistProfile[]).map((p) => (
            <option key={p} value={p}>
              {PROFILE_LABEL[p]}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-xs text-ink-muted">
        País
        <select name="country" defaultValue={filters.country ?? ''} className={input}>
          <option value="">Todos</option>
          {(Object.keys(COUNTRY_LABEL) as WaitlistCountry[]).map((c) => (
            <option key={c} value={c}>
              {COUNTRY_LABEL[c]}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-xs text-ink-muted">
        Entrevista
        <select name="interview" defaultValue={filters.interview ?? ''} className={input}>
          <option value="">Todos</option>
          <option value="yes">Acepta</option>
          <option value="no">No acepta</option>
        </select>
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="grid gap-1 text-xs text-ink-muted">
          Desde
          <input name="from" type="date" defaultValue={filters.from ?? ''} className={input} />
        </label>
        <label className="grid gap-1 text-xs text-ink-muted">
          Hasta
          <input name="to" type="date" defaultValue={filters.to ?? ''} className={input} />
        </label>
      </div>
      <div className="flex gap-2 sm:col-span-2 lg:col-span-6 lg:justify-end">
        <Link
          href="/waitlist"
          className="inline-flex min-h-11 items-center rounded-xl px-4 text-sm text-ink-muted underline-offset-4 hover:underline"
        >
          Limpiar
        </Link>
        <button
          type="submit"
          className="min-h-11 rounded-xl border border-brand-line px-5 text-sm font-medium text-brand-text"
        >
          Aplicar filtros
        </button>
      </div>
    </form>
  );
}

export function hrefForPage(filters: WaitlistFilters, page: number): string {
  const params = new URLSearchParams();
  if (filters.q) params.set('q', filters.q);
  if (filters.profile) params.set('profile', filters.profile);
  if (filters.country) params.set('country', filters.country);
  if (filters.interview) params.set('interview', filters.interview);
  if (filters.from) params.set('from', filters.from);
  if (filters.to) params.set('to', filters.to);
  if (page > 1) params.set('page', String(page));
  return `/waitlist${params.size ? `?${params.toString()}` : ''}`;
}

const NAME_MISSING = 'Sin nombre (registro anterior)';

export function WaitlistTable({
  rows,
  total,
  page,
  pages,
  filters,
}: {
  rows: WaitlistRow[];
  total: number;
  page: number;
  pages: number;
  filters: WaitlistFilters;
}) {
  return (
    <section aria-labelledby="waitlist-table-title" className="mt-6">
      <h2 id="waitlist-table-title" className="text-sm text-ink-muted">
        {total} {total === 1 ? 'registro' : 'registros'} · más recientes primero
      </h2>
      {rows.length === 0 ? (
        <p
          role="status"
          className="mt-3 rounded-2xl border border-line bg-surface-100 p-6 text-sm text-ink-muted"
        >
          {total === 0 && !hasFilters(filters)
            ? 'Todavía no hay registros en la lista de espera.'
            : 'Ningún registro coincide con estos filtros.'}
        </p>
      ) : (
        <>
          <ul className="mt-3 grid gap-3 lg:hidden">
            {rows.map((row) => (
              <li key={row.id} className="rounded-2xl border border-line bg-surface-100 p-4">
                <Link
                  href={`/waitlist/${row.id}`}
                  className="font-semibold underline-offset-4 hover:underline"
                >
                  {row.fullName ?? NAME_MISSING}
                </Link>
                <p className="mt-1 break-all text-sm text-ink-muted">{row.email}</p>
                <p className="mt-2 text-xs text-ink-muted">
                  {[row.companyName, PROFILE_LABEL[row.profile], COUNTRY_LABEL[row.country]]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-ink-faint">{formatDate(row.createdAt)}</span>
                  {row.interviewOptIn ? <Badge variant="brand">Entrevista</Badge> : null}
                  <EmailStatusBadge status={row.welcomeEmail?.status} />
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-3 hidden overflow-x-auto rounded-2xl border border-line bg-surface-100 lg:block">
            <table className="w-full min-w-[960px] text-left text-sm">
              <thead className="bg-surface-200 text-ink-muted">
                <tr>
                  <th scope="col" className="p-3">
                    Contacto
                  </th>
                  <th scope="col" className="p-3">
                    Correo
                  </th>
                  <th scope="col" className="p-3">
                    Empresa o startup
                  </th>
                  <th scope="col" className="p-3">
                    Perfil
                  </th>
                  <th scope="col" className="p-3">
                    País
                  </th>
                  <th scope="col" className="p-3">
                    Registro
                  </th>
                  <th scope="col" className="p-3">
                    Entrevista
                  </th>
                  <th scope="col" className="p-3">
                    Correo de bienvenida
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-t border-line align-top">
                    <td className="p-3 font-medium">
                      <Link
                        href={`/waitlist/${row.id}`}
                        className="underline-offset-4 hover:underline"
                      >
                        {row.fullName ?? <span className="text-ink-faint">{NAME_MISSING}</span>}
                      </Link>
                    </td>
                    <td className="break-all p-3 text-ink-muted">{row.email}</td>
                    <td className="p-3">
                      {row.companyName ?? <span className="text-ink-faint">—</span>}
                    </td>
                    <td className="p-3">{PROFILE_LABEL[row.profile]}</td>
                    <td className="p-3">{COUNTRY_LABEL[row.country]}</td>
                    <td className="whitespace-nowrap p-3 text-ink-muted">
                      {formatDate(row.createdAt)}
                    </td>
                    <td className="p-3">{row.interviewOptIn ? 'Sí' : 'No'}</td>
                    <td className="p-3">
                      <EmailStatusBadge status={row.welcomeEmail?.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {pages > 1 ? (
        <nav
          aria-label="Páginas de la lista de espera"
          className="mt-5 flex items-center justify-between text-sm"
        >
          <span>
            Página {page} de {pages}
          </span>
          <div className="flex gap-4">
            {page > 1 ? <Link href={hrefForPage(filters, page - 1)}>Anterior</Link> : null}
            {page < pages ? <Link href={hrefForPage(filters, page + 1)}>Siguiente</Link> : null}
          </div>
        </nav>
      ) : null}
    </section>
  );
}

function hasFilters(f: WaitlistFilters): boolean {
  return !!(f.q || f.profile || f.country || f.interview || f.from || f.to);
}
