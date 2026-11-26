import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Badge } from '@fondealo/ui';
import { ChecksPanel, CompanyPanel, EvidencePanel, Timeline } from '@/components/case-detail';
import { DecisionPanel } from '@/components/decision-panel';
import { Shell } from '@/components/shell';
import { StatusChip } from '@/components/status-chip';
import { requireStaff } from '@/lib/auth/staff';
import { getCase } from '@/lib/data';
import { adminEnv, capabilities, separationMode } from '@/lib/env';
import { ageLabel } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function CasePage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff('case.read');
  const { id } = await params;
  const now = new Date();
  const c = await getCase(staff, id, now);
  if (!c) notFound();
  const env = adminEnv();
  const caps = capabilities();

  return (
    <Shell staff={staff} env={env} active="/">
      <Link
        href="/"
        className="inline-flex min-h-11 items-center text-sm text-ink-muted hover:text-ink"
      >
        ← Cola de revisión
      </Link>
      <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-text">
        Expediente KYB
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="font-brand text-3xl font-semibold tracking-tight sm:text-4xl">
          {c.legalName}
        </h1>
        <StatusChip status={c.status} />
        {staff.preview ? <Badge variant="gold">Caso ficticio</Badge> : null}
      </div>
      <p className="mt-2 text-sm text-ink-muted">Recibido {ageLabel(c.submittedAt, now)}</p>

      <nav aria-label="Secciones del expediente" className="mt-7 flex gap-2 overflow-x-auto pb-1">
        {[
          ['company', 'Empresa'],
          ['evidence', 'Evidencia'],
          ['checks', 'Verificaciones'],
          ['timeline', 'Historial'],
          ['decision', 'Decisión'],
        ].map(([target, label]) => (
          <a
            key={target}
            href={`#${target}`}
            className="flex min-h-10 shrink-0 items-center rounded-full border border-line bg-surface-100 px-4 text-xs font-medium text-ink-muted transition-colors hover:border-brand-line hover:text-brand-text"
          >
            {label}
          </a>
        ))}
      </nav>

      <div className="mt-7 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          <CompanyPanel c={c} audited={caps.persistsDecisions} preview={staff.preview} />
          <EvidencePanel c={c} preview={staff.preview} />
          <ChecksPanel c={c} />
          <Timeline c={c} now={now} />
        </div>
        <div className="xl:sticky xl:top-6 xl:max-h-[calc(100vh-3rem)] xl:overflow-y-auto xl:rounded-2xl">
          <DecisionPanel
            caseId={c.id}
            legalName={c.legalName}
            status={c.status}
            actor={{
              id: staff.id,
              personId: staff.personId,
              roles: staff.roles,
              status: staff.status,
            }}
            preparedBy={c.preparedBy}
            preparedByPersonId={c.preparedByPersonId}
            separation={separationMode()}
            env={env}
            capabilities={{
              persistsDecisions: caps.persistsDecisions && !staff.preview,
              queuesPassportIssuance: caps.queuesPassportIssuance,
            }}
          />
        </div>
      </div>
    </Shell>
  );
}
