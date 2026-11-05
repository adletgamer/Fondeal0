'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  archiveCrmLead,
  createCrmActivity,
  createCrmLead,
  saveCrmLeadContact,
  updateCrmLead,
  restoreCrmLead,
} from '@/lib/crm/actions';
import type { CrmLeadSegment } from '@fondealo/research-db';
import type { CrmLeadStage } from '@fondealo/research-db';
import { moveCrmLead } from '@/lib/crm/actions';
import { canTransitionCrmLead, CRM_LEAD_STAGES, CRM_STAGE_LABELS } from '@/lib/research/workflow';

type MemberOption = { id: string; displayName: string };
type LeadValue = {
  id?: string;
  displayName?: string;
  segment?: CrmLeadSegment;
  countryCode?: string;
  businessStage?: string | null;
  source?: string | null;
  website?: string | null;
  notes?: string | null;
  assignedToMemberId?: string | null;
};

function FormNotice({ error, notice }: { error: string | null; notice: string | null }) {
  return error ? (
    <p role="alert" className="text-sm text-danger-text">
      {error}
    </p>
  ) : notice ? (
    <p role="status" className="text-sm text-success-text">
      {notice}
    </p>
  ) : null;
}

export function CrmLeadForm({
  lead,
  members,
  canAssign,
}: {
  lead?: LeadValue;
  members: MemberOption[];
  canAssign: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [nextPath, setNextPath] = useState<string | null>(null);
  async function submit(formData: FormData) {
    setBusy(true);
    setError(null);
    setNotice(null);
    setNextPath(null);
    const result = lead?.id ? await updateCrmLead(formData) : await createCrmLead(formData);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    if ('warning' in result && typeof result.warning === 'string' && result.warning) {
      setNotice(result.warning);
      if ('leadId' in result && result.leadId) setNextPath(`/crm/leads/${result.leadId}`);
    } else setNotice(lead?.id ? 'Cambios guardados.' : 'Prospecto registrado.');
    if ('leadId' in result && result.leadId && !('warning' in result && result.warning))
      router.push(`/crm/leads/${result.leadId}`);
    else router.refresh();
  }
  return (
    <form
      action={submit}
      className="space-y-5 rounded-2xl border border-line bg-surface-100 p-5 sm:p-6"
    >
      {lead?.id ? <input type="hidden" name="leadId" value={lead.id} /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium sm:col-span-2">
          Empresa, organización o comunidad
          <input
            required
            name="displayName"
            maxLength={120}
            defaultValue={lead?.displayName ?? ''}
            className="mt-2 min-h-11 w-full rounded-lg border border-line bg-surface-0 px-3"
          />
        </label>
        <p className="-mt-2 text-xs text-ink-muted sm:col-span-2">
          Para una persona (por ejemplo, un inversor individual), usa una referencia interna aquí;
          su nombre real se guarda en Contacto privado.
        </p>
        <label className="text-sm font-medium">
          Tipo de relación
          <select
            name="segment"
            defaultValue={lead?.segment ?? 'Business'}
            className="mt-2 min-h-11 w-full rounded-lg border border-line bg-surface-0 px-3"
          >
            <option value="Business">Business</option>
            <option value="Investor">Investor</option>
            <option value="Partner">Partner</option>
            <option value="Community">Community</option>
          </select>
        </label>
        <label className="text-sm font-medium">
          País · ISO 3166-1 alpha-2
          <input
            required
            name="countryCode"
            pattern="[A-Za-z]{2}"
            maxLength={2}
            defaultValue={lead?.countryCode ?? 'PE'}
            className="mt-2 min-h-11 w-full rounded-lg border border-line bg-surface-0 px-3 uppercase"
          />
        </label>
        <label className="text-sm font-medium">
          Etapa del negocio
          <input
            name="businessStage"
            maxLength={100}
            defaultValue={lead?.businessStage ?? ''}
            placeholder="Ej. pre-seed, operación local"
            className="mt-2 min-h-11 w-full rounded-lg border border-line bg-surface-0 px-3"
          />
        </label>
        <label className="text-sm font-medium">
          Fuente
          <input
            name="source"
            maxLength={150}
            defaultValue={lead?.source ?? ''}
            placeholder="Evento, inbound, referido institucional"
            className="mt-2 min-h-11 w-full rounded-lg border border-line bg-surface-0 px-3"
          />
        </label>
        <label className="text-sm font-medium sm:col-span-2">
          Sitio web
          <input
            type="url"
            name="website"
            maxLength={300}
            defaultValue={lead?.website ?? ''}
            placeholder="https://"
            className="mt-2 min-h-11 w-full rounded-lg border border-line bg-surface-0 px-3"
          />
        </label>
        <label className="text-sm font-medium sm:col-span-2">
          Notas internas sin datos personales
          <textarea
            name="notes"
            maxLength={1200}
            defaultValue={lead?.notes ?? ''}
            className="mt-2 min-h-24 w-full rounded-lg border border-line bg-surface-0 p-3"
          />
        </label>
        {canAssign ? (
          <label className="text-sm font-medium sm:col-span-2">
            Responsable
            <select
              name="assignedToMemberId"
              defaultValue={lead?.assignedToMemberId ?? members[0]?.id ?? ''}
              className="mt-2 min-h-11 w-full rounded-lg border border-line bg-surface-0 px-3"
            >
              {members.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.displayName}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
      {!lead?.id ? (
        <fieldset className="grid gap-4 border-t border-line pt-5 sm:grid-cols-2">
          <legend className="text-base font-semibold">Contacto privado opcional</legend>
          <p className="text-sm text-ink-muted sm:col-span-2">
            Usa este campo para la organización. Nombre, correo y teléfono de una persona van en la
            base separada de contactos. No se envía ninguna comunicación automáticamente.
          </p>
          <label className="text-sm font-medium">
            Nombre de contacto
            <input
              name="contactName"
              maxLength={120}
              autoComplete="name"
              className="mt-2 min-h-11 w-full rounded-lg border border-line bg-surface-0 px-3"
            />
          </label>
          <label className="text-sm font-medium">
            Cargo
            <input
              name="contactRoleTitle"
              maxLength={120}
              className="mt-2 min-h-11 w-full rounded-lg border border-line bg-surface-0 px-3"
            />
          </label>
          <label className="text-sm font-medium">
            Correo
            <input
              name="contactEmail"
              type="email"
              maxLength={254}
              autoComplete="email"
              className="mt-2 min-h-11 w-full rounded-lg border border-line bg-surface-0 px-3"
            />
          </label>
          <label className="text-sm font-medium">
            Teléfono
            <input
              name="contactPhone"
              type="tel"
              maxLength={60}
              autoComplete="tel"
              className="mt-2 min-h-11 w-full rounded-lg border border-line bg-surface-0 px-3"
            />
          </label>
        </fieldset>
      ) : null}
      <FormNotice error={error} notice={notice} />
      {nextPath ? (
        <Link
          className="inline-flex min-h-10 items-center text-sm text-brand-text underline"
          href={nextPath}
        >
          Abrir prospecto y completar contacto privado
        </Link>
      ) : null}
      <button
        disabled={busy}
        className="min-h-11 rounded-lg bg-brand-fill px-4 font-semibold text-on-brand disabled:opacity-60"
        type="submit"
      >
        {busy ? 'Guardando…' : lead?.id ? 'Guardar cambios' : 'Crear prospecto'}
      </button>
    </form>
  );
}

export function CrmActivityForm({ leadId }: { leadId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(formData: FormData) {
    setBusy(true);
    setError(null);
    setNotice(null);
    const result = await createCrmActivity(formData);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setNotice('Actividad registrada.');
    router.refresh();
  }
  return (
    <form action={submit} className="space-y-3 rounded-xl border border-line bg-surface-100 p-4">
      <input type="hidden" name="leadId" value={leadId} />
      <h3 className="font-semibold">Registrar actividad</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">
          Tipo
          <select
            name="type"
            defaultValue="Call"
            className="mt-1 min-h-10 w-full rounded-lg border border-line bg-surface-0 px-3"
          >
            <option value="Call">Llamada</option>
            <option value="Email">Correo</option>
            <option value="Meeting">Reunión</option>
            <option value="Note">Nota</option>
            <option value="FollowUp">Seguimiento</option>
          </select>
        </label>
        <label className="text-sm">
          Próxima acción (opcional)
          <input
            name="nextAction"
            maxLength={300}
            className="mt-1 min-h-10 w-full rounded-lg border border-line bg-surface-0 px-3"
          />
        </label>
        <label className="text-sm sm:col-span-2">
          Resumen sin datos personales
          <textarea
            required
            name="summary"
            maxLength={500}
            className="mt-1 min-h-20 w-full rounded-lg border border-line bg-surface-0 p-3"
          />
        </label>
        <label className="text-sm">
          Fecha del seguimiento
          <input
            type="datetime-local"
            name="nextActionAt"
            className="mt-1 min-h-10 w-full rounded-lg border border-line bg-surface-0 px-3"
          />
        </label>
        <label className="text-sm">
          Reunión programada para
          <input
            type="datetime-local"
            name="scheduledFor"
            className="mt-1 min-h-10 w-full rounded-lg border border-line bg-surface-0 px-3"
          />
        </label>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="clearNextAction" />
        Marcar como resuelta la acción de seguimiento actual
      </label>
      <p className="text-xs text-ink-muted">
        Las reuniones requieren fecha y hora. No se conectan calendarios ni se envían correos.
      </p>
      <FormNotice error={error} notice={notice} />
      <button
        disabled={busy}
        className="min-h-10 rounded-lg border border-line px-4 text-sm font-medium disabled:opacity-60"
      >
        {busy ? 'Guardando…' : 'Guardar actividad'}
      </button>
    </form>
  );
}

export function CrmContactForm({
  leadId,
  contact,
}: {
  leadId: string;
  contact: {
    fullName: string | null;
    email: string | null;
    phone: string | null;
    roleTitle: string | null;
    preferredChannel: string | null;
    doNotContact: boolean;
    retentionUntil: Date | null;
  } | null;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(formData: FormData) {
    setBusy(true);
    setError(null);
    setNotice(null);
    const result = await saveCrmLeadContact(formData);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setNotice('Contacto privado actualizado.');
    router.refresh();
  }
  return (
    <form action={submit} className="space-y-3 rounded-xl border border-line bg-surface-100 p-4">
      <input type="hidden" name="leadId" value={leadId} />
      <h3 className="font-semibold">Contacto privado</h3>
      <p className="text-xs text-ink-muted">
        Estos datos viven en la base aislada de contactos. Cada lectura queda auditada.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">
          Nombre
          <input
            name="fullName"
            maxLength={120}
            defaultValue={contact?.fullName ?? ''}
            autoComplete="name"
            className="mt-1 min-h-10 w-full rounded-lg border border-line bg-surface-0 px-3"
          />
        </label>
        <label className="text-sm">
          Cargo
          <input
            name="roleTitle"
            maxLength={120}
            defaultValue={contact?.roleTitle ?? ''}
            className="mt-1 min-h-10 w-full rounded-lg border border-line bg-surface-0 px-3"
          />
        </label>
        <label className="text-sm">
          Correo
          <input
            name="email"
            type="email"
            maxLength={254}
            defaultValue={contact?.email ?? ''}
            className="mt-1 min-h-10 w-full rounded-lg border border-line bg-surface-0 px-3"
          />
        </label>
        <label className="text-sm">
          Teléfono
          <input
            name="phone"
            type="tel"
            maxLength={60}
            defaultValue={contact?.phone ?? ''}
            className="mt-1 min-h-10 w-full rounded-lg border border-line bg-surface-0 px-3"
          />
        </label>
        <label className="text-sm">
          Canal preferido
          <select
            name="preferredChannel"
            defaultValue={contact?.preferredChannel ?? ''}
            className="mt-1 min-h-10 w-full rounded-lg border border-line bg-surface-0 px-3"
          >
            <option value="">Sin indicar</option>
            <option value="Email">Correo</option>
            <option value="Phone">Teléfono</option>
            <option value="WhatsApp">WhatsApp</option>
            <option value="LinkedIn">LinkedIn</option>
          </select>
        </label>
        <label className="text-sm">
          Retener hasta
          <input
            type="date"
            name="retentionUntil"
            defaultValue={contact?.retentionUntil?.toISOString().slice(0, 10) ?? ''}
            className="mt-1 min-h-10 w-full rounded-lg border border-line bg-surface-0 px-3"
          />
        </label>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="doNotContact"
          defaultChecked={contact?.doNotContact ?? false}
        />
        No contactar
      </label>
      <FormNotice error={error} notice={notice} />
      <button
        disabled={busy}
        className="min-h-10 rounded-lg border border-line px-4 text-sm font-medium disabled:opacity-60"
      >
        {busy ? 'Guardando…' : 'Guardar contacto'}
      </button>
    </form>
  );
}

export function ArchiveLeadForm({ leadId }: { leadId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  async function submit(formData: FormData) {
    if (!window.confirm('¿Archivar este prospecto? Se conservará el historial de auditoría.'))
      return;
    const result = await archiveCrmLead(formData);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.push('/crm/leads');
    router.refresh();
  }
  return (
    <form action={submit} className="space-y-2">
      <input type="hidden" name="leadId" value={leadId} />
      <button className="min-h-10 rounded-lg border border-danger-text/40 px-3 text-sm text-danger-text">
        Archivar
      </button>
      {error ? (
        <p role="alert" className="text-sm text-danger-text">
          {error}
        </p>
      ) : null}
    </form>
  );
}

export function RestoreLeadForm({ leadId }: { leadId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  async function submit(formData: FormData) {
    const result = await restoreCrmLead(formData);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.push(`/crm/leads/${leadId}`);
    router.refresh();
  }
  return (
    <form action={submit} className="space-y-2">
      <input type="hidden" name="leadId" value={leadId} />
      <button className="min-h-10 rounded-lg border border-line px-3 text-sm">
        Restaurar prospecto
      </button>
      {error ? (
        <p role="alert" className="text-sm text-danger-text">
          {error}
        </p>
      ) : null}
    </form>
  );
}

export function CrmStageForm({ leadId, stage }: { leadId: string; stage: CrmLeadStage }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const options = CRM_LEAD_STAGES.filter((candidate) => canTransitionCrmLead(stage, candidate));
  async function submit(formData: FormData) {
    setBusy(true);
    setError(null);
    const result = await moveCrmLead(formData);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.refresh();
  }
  return (
    <form action={submit} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="leadId" value={leadId} />
      <label className="text-sm">
        Cambiar etapa
        <select
          name="stage"
          required
          defaultValue=""
          className="mt-1 min-h-10 rounded-lg border border-line bg-surface-0 px-3"
        >
          <option value="" disabled>
            Selecciona
          </option>
          {options.map((option) => (
            <option key={option} value={option}>
              {CRM_STAGE_LABELS[option]}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm">
        Nota opcional
        <input
          name="summary"
          maxLength={300}
          className="mt-1 min-h-10 rounded-lg border border-line bg-surface-0 px-3"
        />
      </label>
      <button
        disabled={busy}
        className="min-h-10 rounded-lg border border-line px-4 text-sm font-medium disabled:opacity-60"
      >
        {busy ? 'Guardando…' : 'Actualizar etapa'}
      </button>
      {error ? (
        <p role="alert" className="w-full text-sm text-danger-text">
          {error}
        </p>
      ) : null}
    </form>
  );
}
