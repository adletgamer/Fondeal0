import { prisma } from '@fondealo/database';
import { Shell } from '@/components/shell';
import { requireStaff } from '@/lib/auth/staff';
import { adminEnv } from '@/lib/env';

export const dynamic = 'force-dynamic';

const EVENT_LABELS: Record<string, string> = {
  'owner.bootstrap': 'Cuentas Owner inicializadas',
  'staff.invitation.created': 'Invitación creada',
  'staff.invitation.activated': 'Acceso activado',
  'staff.invitation.reissued': 'Invitación renovada',
  'staff.access.changed': 'Acceso modificado',
  'auth.session.created': 'Sesión iniciada',
  'auth.logout.completed': 'Sesión cerrada',
  'auth.mfa.enrollment.started': 'Autenticador configurado',
  'auth.mfa.totp.verified': 'Código de autenticador verificado',
  'auth.mfa.backup.verified': 'Código de respaldo utilizado',
  'auth.password.reset.requested': 'Recuperación solicitada',
  'auth.password.reset.completed': 'Contraseña restablecida',
  'waitlist.list.viewed': 'Lista de espera consultada',
  'waitlist.entry.viewed': 'Registro de lista de espera consultado',
};

export default async function AuditPage() {
  const staff = await requireStaff('staff.manage');
  const events = await prisma.adminAuthAudit.findMany({
    select: { id: true, authUserId: true, action: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  return (
    <Shell staff={staff} env={adminEnv()} active="/audit">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-text">
            Seguridad / trazabilidad
          </p>
          <h1 className="mt-2 font-brand text-3xl font-semibold tracking-tight sm:text-4xl">
            Auditoría de acceso
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-muted">
            Últimos 100 eventos registrados. Las decisiones KYB siguen deshabilitadas.
          </p>
        </div>
        <span className="rounded-full border border-line bg-surface-100 px-3 py-1.5 text-xs text-ink-muted">
          {events.length} eventos
        </span>
      </div>
      {events.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-line bg-surface-100 p-8 text-center text-sm text-ink-muted">
          Todavía no hay eventos de acceso.
        </p>
      ) : (
        <ol className="mt-7 space-y-2">
          {events.map((event) => (
            <li
              key={event.id}
              className="rounded-2xl border border-line bg-surface-100 px-4 py-4 sm:px-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">
                    {EVENT_LABELS[event.action] ?? 'Evento de acceso'}
                  </p>
                  <code className="mt-1 block break-all text-[11px] text-ink-faint">
                    {event.action}
                  </code>
                </div>
                <time className="text-xs text-ink-muted" dateTime={event.createdAt.toISOString()}>
                  {event.createdAt.toLocaleString('es-PE')}
                </time>
              </div>
              <details className="mt-3 text-xs text-ink-muted">
                <summary className="w-fit cursor-pointer hover:text-ink">
                  Identidad y referencia
                </summary>
                <div className="mt-2 space-y-1 rounded-lg bg-surface-0 p-3 font-mono text-[11px]">
                  <p className="break-all">Cuenta: {event.authUserId || 'Sistema'}</p>
                  <p className="break-all">Evento: {event.id}</p>
                </div>
              </details>
            </li>
          ))}
        </ol>
      )}
    </Shell>
  );
}
