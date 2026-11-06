import Link from 'next/link';
import { Shell } from '@/components/shell';
import { SessionManager } from '@/components/session-actions';
import { requireStaff } from '@/lib/auth/staff';
import { adminEnv } from '@/lib/env';
import { can, ROLE_LABEL } from '@/lib/kyb/authz';

export const dynamic = 'force-dynamic';

export default async function AccountPage() {
  const staff = await requireStaff();
  return (
    <Shell staff={staff} env={adminEnv()} active="/account">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-text">
        Seguridad / cuenta
      </p>
      <h1 className="mt-2 font-brand text-3xl font-semibold tracking-tight sm:text-4xl">
        Mi acceso
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-muted">
        Consulta tus permisos y controla los dispositivos con una sesión abierta.
      </p>
      <div className="mt-7 grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-line bg-surface-100 p-5 sm:p-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-faint">
            Permisos vigentes
          </p>
          <h2 className="mt-3 font-brand text-xl font-semibold">
            {staff.roles.map((role) => ROLE_LABEL[role]).join(' · ')}
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-muted">
            Los permisos se comprueban al consultar páginas y ejecutar acciones.
          </p>
        </section>
        <section className="rounded-2xl border border-line bg-surface-100 p-5 sm:p-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-faint">
            Protección de acceso
          </p>
          <h2 className="mt-3 font-brand text-xl font-semibold">Segundo factor obligatorio</h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-muted">
            Tu sesión se valida en la base de datos en cada acceso.
          </p>
        </section>
      </div>
      <section className="mt-8 rounded-2xl border border-line bg-surface-100 p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-faint">
              Dispositivos
            </p>
            <h2 className="mt-2 font-brand text-xl font-semibold">Sesiones activas</h2>
          </div>
          <p className="text-xs text-ink-muted">Revoca cualquier sesión que no reconozcas.</p>
        </div>
        <SessionManager />
      </section>
      {staff.preview ? (
        <p className="mt-8 text-sm text-info-text">
          Los expedientes disponibles en este entorno son ejemplos sintéticos.
        </p>
      ) : null}
      {can(staff, 'case.read') ? (
        <Link href="/" className="mt-6 inline-block text-sm underline">
          Ir a la cola KYB
        </Link>
      ) : null}
    </Shell>
  );
}
