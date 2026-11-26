import type { ReactNode } from 'react';
import Link from 'next/link';
import { Badge, cn } from '@fondealo/ui';
import { capabilities } from '@/lib/env';
import type { AdminEnv } from '@/lib/kyb/types';
import type { StaffSession } from '@/lib/auth/staff';
import { ROLE_LABEL } from '@/lib/kyb/authz';
import { can } from '@/lib/kyb/authz';
import { SignOutButton } from './session-actions';

/** The frame of every signed-in page: identity, environment, and honest status. */
export function Shell({
  staff,
  env,
  active = '/',
  children,
}: {
  staff: StaffSession;
  env: AdminEnv;
  active?: string;
  children: ReactNode;
}) {
  const nav = [
    { href: '/account', label: 'Mi acceso' },
    ...(can(staff, 'case.read')
      ? [
          { href: '/', label: 'Cola KYB' },
          { href: '/businesses', label: 'Empresas' },
        ]
      : []),
    ...(can(staff, 'waitlist.read') ? [{ href: '/waitlist', label: 'Lista de espera' }] : []),
    ...(can(staff, 'staff.manage')
      ? [
          { href: '/staff', label: 'Personal' },
          { href: '/audit', label: 'Auditoría' },
        ]
      : []),
  ];
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[252px_minmax(0,1fr)]">
      <aside className="border-b border-line bg-surface-100/80 lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:border-b-0 lg:border-r">
        <div className="flex items-center gap-3 px-5 py-5 lg:px-6 lg:py-7">
          <span
            aria-hidden="true"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-brand-line bg-brand-soft font-brand text-xl font-semibold text-brand-text"
          >
            F
          </span>
          <div>
            <p className="font-brand text-lg font-semibold leading-tight tracking-tight">
              Fondealo
            </p>
            <p className="text-xs text-ink-muted">Administración</p>
          </div>
        </div>
        <p className="hidden px-6 pb-3 pt-5 text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-faint lg:block">
          Espacio de trabajo
        </p>
        <nav
          aria-label="Secciones"
          className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:px-3 lg:pb-0"
        >
          {nav.map((item, index) => (
            <Link
              key={item.label}
              href={item.href}
              aria-current={active === item.href ? 'page' : undefined}
              className={cn(
                'flex min-h-11 shrink-0 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors',
                active === item.href
                  ? 'bg-brand-soft text-brand-text ring-1 ring-inset ring-brand-line'
                  : 'text-ink-muted hover:bg-surface-200/60 hover:text-ink',
              )}
            >
              <span
                aria-hidden="true"
                className="hidden w-5 font-mono text-[11px] opacity-70 lg:block"
              >
                {String(index + 1).padStart(2, '0')}
              </span>
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto hidden border-t border-line p-5 lg:block">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-faint">
            Entorno actual
          </p>
          <div className="mt-3 flex items-center gap-2">
            <Badge variant="gold" dot="static">
              {env === 'testnet' ? 'Testnet' : 'Producción'}
            </Badge>
            {staff.preview ? (
              <span className="text-xs text-ink-muted">Datos de ejemplo</span>
            ) : null}
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-0/80 px-5 py-3 backdrop-blur sm:px-8">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="gold" dot="static">
              {env === 'testnet' ? 'Testnet' : 'Producción'}
            </Badge>
            {staff.preview ? <Badge variant="info">Datos de ejemplo</Badge> : null}
          </div>
          <div className="flex min-w-0 items-center gap-3">
            <div className="min-w-0 text-right">
              <p className="truncate text-sm font-medium">{staff.name}</p>
              <p className="truncate text-xs text-ink-muted">
                {staff.roles.map((r) => ROLE_LABEL[r]).join(', ')}
              </p>
            </div>
            <SignOutButton />
          </div>
        </header>

        {!capabilities().persistsDecisions ? (
          <p
            role="note"
            className="border-b border-line bg-info-soft px-5 py-2.5 text-[13px] leading-relaxed text-info-text sm:px-8"
          >
            Vista previa: las decisiones aún no se guardan y no se emite ningún Pasaporte.
          </p>
        ) : null}

        <main
          id="main"
          className="mx-auto w-full max-w-[1480px] px-5 py-7 sm:px-8 sm:py-10 lg:px-10"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
