import Link from 'next/link';
import type { ReactNode } from 'react';
import type { TeamSession } from '@/lib/auth/session';
import { SignOutButton } from './sign-out-button';

const NAV = [
  { href: '/', label: 'Resumen', ready: true },
  { href: '/crm', label: 'CRM Overview', ready: true },
  { href: '/crm/leads', label: 'Prospectos', ready: true },
  { href: '/crm/pipeline', label: 'Pipeline', ready: true },
  { href: '/crm/follow-ups', label: 'Seguimientos', ready: true },
  { href: '/crm/reports', label: 'Reportes', ready: true },
  { href: '/research-crm', label: 'CRM de investigación', ready: true },
  { href: '/interviews', label: 'Entrevistas', ready: true },
  { href: '/research-insights', label: 'Hallazgos', ready: true },
  { href: '/product-reviews', label: 'Revisiones de producto', ready: false },
  { href: '/sprint-board', label: 'Sprint board', ready: true },
  { href: '/team-settings', label: 'Equipo y acceso', ready: true },
] as const;

export function TeamShell({
  member,
  active,
  children,
}: {
  member: TeamSession;
  active: string;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[252px_minmax(0,1fr)]">
      <aside className="border-b border-line bg-surface-100 lg:min-h-screen lg:border-b-0 lg:border-r">
        <div className="flex items-center gap-3 px-5 py-5">
          <span
            className="grid h-10 w-10 place-items-center rounded-xl bg-brand-soft font-bold text-brand-text"
            aria-hidden="true"
          >
            F
          </span>
          <div>
            <p className="font-semibold">Fondealo</p>
            <p className="text-xs text-ink-muted">Workspace del equipo</p>
          </div>
        </div>
        <nav
          aria-label="Navegación del equipo"
          className="team-scrollbar flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col"
        >
          {NAV.map((item) =>
            item.ready ? (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active === item.href ? 'page' : undefined}
                className={`flex min-h-11 shrink-0 items-center rounded-lg px-3 text-sm font-medium transition-colors ${active === item.href ? 'bg-surface-200 text-ink' : 'text-ink-muted hover:bg-surface-200/60 hover:text-ink'}`}
              >
                {item.label}
              </Link>
            ) : (
              <span
                key={item.href}
                aria-disabled="true"
                className="flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-3 text-sm text-ink-faint"
              >
                {item.label}
                <span className="rounded bg-surface-200 px-1.5 py-0.5 text-[10px]">
                  Próximamente
                </span>
              </span>
            ),
          )}
        </nav>
      </aside>
      <div className="min-w-0">
        <header className="flex min-h-16 items-center justify-between gap-3 border-b border-line px-5 sm:px-8">
          <span className="text-xs font-medium uppercase tracking-wider text-ink-faint">
            Espacio privado
          </span>
          <div className="flex items-center gap-3">
            <span className="max-w-40 truncate text-sm text-ink-muted">{member.displayName}</span>
            <SignOutButton />
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-7xl px-5 py-8 sm:px-8 lg:py-10">
          {children}
        </main>
      </div>
    </div>
  );
}
