import { notFound } from 'next/navigation';
import { researchDb } from '@fondealo/research-db';
import { TeamShell } from '@/components/shell';
import { SectionHeading } from '@/components/section-heading';
import { ParticipantForm } from '@/components/participant-form';
import { requireTeamMember } from '@/lib/auth/session';
import { canPerform } from '@/lib/auth/permissions';

export const dynamic = 'force-dynamic';

export default async function NewParticipantPage() {
  const member = await requireTeamMember();
  if (!canPerform(member.roles, 'participant.create')) notFound();
  const study = await researchDb.researchStudy.findFirst({
    where: { status: 'Active' },
    orderBy: { createdAt: 'desc' },
  });
  return (
    <TeamShell member={member} active="/research-crm">
      <SectionHeading
        title="Registrar participante"
        description={study ? `Se asociará al estudio ${study.title}.` : 'No hay un estudio activo.'}
      />
      {study ? (
        <ParticipantForm studyId={study.id} />
      ) : (
        <p
          role="status"
          className="rounded-xl border border-line bg-surface-100 p-5 text-sm text-ink-muted"
        >
          Crea un estudio activo antes de registrar participantes.
        </p>
      )}
    </TeamShell>
  );
}
