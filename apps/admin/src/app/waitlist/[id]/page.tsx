import type { ReactNode } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@fondealo/database';
import { Shell } from '@/components/shell';
import { EmailStatusBadge, formatDate } from '@/components/waitlist-view';
import { requireStaff } from '@/lib/auth/staff';
import { adminEnv } from '@/lib/env';
import { COUNTRY_LABEL, PROFILE_LABEL } from '@/lib/waitlist/labels';
import { getWaitlistEntry, waitlistReaderConfigured } from '@/lib/waitlist/reader';

export const dynamic = 'force-dynamic';

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 border-t border-line py-3 first:border-t-0 sm:grid-cols-[220px_1fr]">
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd className="break-words text-sm">{children}</dd>
    </div>
  );
}

const LOCALE_LABEL: Record<string, string> = { es: 'Español', en: 'Inglés' };

export default async function WaitlistEntryPage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff('waitlist.read');
  if (!waitlistReaderConfigured()) notFound();
  const { id } = await params;
  const entry = await getWaitlistEntry(staff, id);
  if (!entry) notFound();

  await prisma.adminAuthAudit
    .create({
      data: {
        action: 'waitlist.entry.viewed',
        metadata: { actorStaffId: staff.id, entryId: entry.id },
      },
    })
    .catch(() => undefined);

  const mail = entry.welcomeEmail;
  const mailNotes = mail
    ? [
        `${mail.attempts} ${mail.attempts === 1 ? 'intento' : 'intentos'}`,
        mail.lastError ? `último error: ${mail.lastError}` : null,
        mail.sentAt ? `aceptado ${formatDate(mail.sentAt)}` : null,
        mail.deliveredAt ? `entregado ${formatDate(mail.deliveredAt)}` : null,
        mail.bouncedAt ? `rebotó ${formatDate(mail.bouncedAt)}` : null,
      ].filter(Boolean)
    : [];

  return (
    <Shell staff={staff} env={adminEnv()} active="/waitlist">
      <Link href="/waitlist" className="text-sm text-brand-text underline underline-offset-4">
        ← Lista de espera
      </Link>
      <h1 className="mt-4 font-brand text-3xl font-semibold tracking-tight">
        {entry.fullName ?? 'Sin nombre (registro anterior)'}
      </h1>
      <p className="mt-2 text-sm text-ink-muted">
        Contacto de acceso anticipado. No es una empresa verificada ni un expediente KYB.
      </p>
      <dl className="mt-6 rounded-2xl border border-line bg-surface-100 px-5">
        <Row label="Correo">
          {entry.email} <span className="text-ink-faint">(no verificado)</span>
        </Row>
        <Row label="Empresa o startup">{entry.companyName ?? '—'}</Row>
        <Row label="Perfil">{PROFILE_LABEL[entry.profile]}</Row>
        <Row label="País de constitución">{COUNTRY_LABEL[entry.country]}</Row>
        <Row label="Registro">{formatDate(entry.createdAt)}</Row>
        <Row label="Idioma del formulario">{LOCALE_LABEL[entry.locale ?? ''] ?? '—'}</Row>
        <Row label="Entrevista">{entry.interviewOptIn ? 'Acepta ser contactado' : 'No aceptó'}</Row>
        <Row label="Consentimiento">
          {entry.consentVersion} · {formatDate(entry.consentAt)}
        </Row>
        {entry.unsubscribedAt ? <Row label="Baja">{formatDate(entry.unsubscribedAt)}</Row> : null}
        <Row label="Correo de bienvenida">
          <span className="flex flex-wrap items-center gap-2">
            <EmailStatusBadge status={mail?.status} />
            {mailNotes.length ? (
              <span className="text-xs text-ink-muted">{mailNotes.join(' · ')}</span>
            ) : null}
          </span>
        </Row>
      </dl>
      <p className="mt-4 text-xs text-ink-faint">
        “Aceptado por el proveedor” no confirma que llegó a la bandeja de entrada. Solo un aviso del
        proveedor lo marca como entregado.
      </p>
    </Shell>
  );
}
