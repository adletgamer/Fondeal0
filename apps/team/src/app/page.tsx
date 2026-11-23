import { TeamShell } from '@/components/shell';
import { SectionHeading } from '@/components/section-heading';
import { requireTeamMember } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export default async function OverviewPage() {
  const member = await requireTeamMember();

  return (
    <TeamShell member={member} active="/">
      <SectionHeading
        eyebrow="Fondealo · equipo"
        title="Workspace del equipo"
        description="Espacio privado para investigación de producto y coordinación interna."
      />
      <section className="rounded-2xl border border-dashed border-line-strong bg-surface-100 p-8 text-center">
        <div
          className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-surface-200 text-xl"
          aria-hidden="true"
        >
          ◎
        </div>
        <h2 className="mt-4 text-lg font-semibold">Aún no hay actividad registrada</h2>
        <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-ink-muted">
          El workspace inicia vacío. Cuando comience la investigación, aquí aparecerán únicamente
          registros reales.
        </p>
      </section>
    </TeamShell>
  );
}
