import { notFound } from 'next/navigation';
import { researchDb } from '@fondealo/research-db';
import { TeamShell } from '@/components/shell';
import { SectionHeading } from '@/components/section-heading';
import { CrmLeadForm } from '@/components/crm-forms';
import { requireTeamMember } from '@/lib/auth/session';
import { canPerform } from '@/lib/auth/permissions';

export const dynamic = 'force-dynamic';

export default async function NewCrmLeadPage() {
  const member = await requireTeamMember();
  if (!canPerform(member.roles, 'crm.create')) notFound();
  const canAssign = canPerform(member.roles, 'crm.assign');
  const members = canAssign
    ? await researchDb.teamMember.findMany({
        where: { status: 'Active', roles: { hasSome: ['Owner', 'ResearchLead', 'Researcher'] } },
        select: { id: true, displayName: true },
        orderBy: { displayName: 'asc' },
      })
    : [{ id: member.id, displayName: member.displayName }];
  return (
    <TeamShell member={member} active="/crm/leads">
      <SectionHeading
        eyebrow="CRM · Fondealo"
        title="Nuevo prospecto"
        description="Crea una ficha de relación. La cuenta de plataforma y KYB no se crean ni se modifican desde aquí."
      />
      <div className="max-w-3xl">
        <CrmLeadForm members={members} canAssign={canAssign} />
      </div>
    </TeamShell>
  );
}
