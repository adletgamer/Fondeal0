import { redirect } from 'next/navigation';
import { SignInForm } from '@/components/auth-form';
import { getStaffSession } from '@/lib/auth/staff';
import { adminAuthConfigured } from '@/lib/auth/server';

export const dynamic = 'force-dynamic';

export default async function SignInPage() {
  if (await getStaffSession()) redirect('/account');
  return (
    <main className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(480px,0.95fr)]">
      <section className="relative hidden min-h-screen flex-col justify-between overflow-hidden border-r border-line bg-surface-100 p-12 lg:flex xl:p-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-32 top-28 h-96 w-96 rounded-full border border-brand-line bg-brand-soft/30 blur-3xl"
        />
        <div className="relative flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl border border-brand-line bg-brand-soft font-brand text-2xl font-semibold text-brand-text">
            F
          </span>
          <span className="font-brand text-xl font-semibold tracking-tight">Fondealo</span>
        </div>
        <div className="relative max-w-xl">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-brand-text">
            Espacio privado
          </p>
          <h2 className="mt-5 font-brand text-5xl font-semibold leading-[1.08] tracking-tight xl:text-6xl">
            Decisiones claras. Evidencia visible.
          </h2>
          <p className="mt-6 max-w-md text-base leading-relaxed text-ink-muted">
            Revisa expedientes, gestiona accesos y consulta la actividad del equipo desde un entorno
            de administración protegido.
          </p>
        </div>
        <p className="relative text-xs text-ink-faint">Fondealo · Back-office administrativo</p>
      </section>
      <section className="flex min-h-screen flex-col px-5 py-7 sm:px-10 lg:px-14">
        <div className="flex items-center gap-2 lg:justify-end">
          <span className="h-2 w-2 rounded-full bg-brand-fill" />
          <span className="text-xs font-medium uppercase tracking-[0.16em] text-ink-muted">
            Acceso del personal
          </span>
        </div>
        <div className="my-auto flex w-full justify-center py-10">
          {adminAuthConfigured() ? (
            <SignInForm />
          ) : (
            <div className="w-full max-w-md rounded-2xl border border-line bg-surface-100 p-8">
              <p className="font-brand text-lg font-semibold">Fondealo</p>
              <h1 className="mt-6 text-2xl font-semibold">Administración</h1>
              <p className="mt-3 text-ink-muted">
                El acceso del personal aún no está configurado en este entorno. Nadie puede entrar
                todavía.
              </p>
            </div>
          )}
        </div>
        <p className="text-center text-xs leading-relaxed text-ink-faint">
          Acceso exclusivo para personal autorizado. La actividad de acceso queda registrada.
        </p>
      </section>
    </main>
  );
}
