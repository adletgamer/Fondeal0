'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createResearchParticipant } from '@/lib/research/actions';

export function ParticipantForm({ studyId }: { studyId: string }) {
  const router = useRouter();
  const [key, setKey] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => setKey(crypto.randomUUID()), []);

  async function submit(formData: FormData) {
    setBusy(true);
    setError(null);
    const result = await createResearchParticipant(formData);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    if (result.warning) {
      setNotice(result.warning);
      return;
    }
    router.push(`/research-crm/${result.participantId}`);
  }

  return (
    <form
      action={submit}
      className="max-w-3xl space-y-6 rounded-2xl border border-line bg-surface-100 p-6"
    >
      <input type="hidden" name="studyId" value={studyId} />
      <input type="hidden" name="idempotencyKey" value={key} />
      <fieldset className="grid gap-5 sm:grid-cols-2">
        <legend className="mb-1 text-lg font-semibold">Clasificación de investigación</legend>
        <label className="block text-sm font-medium">
          Segmento
          <select
            required
            name="segment"
            defaultValue=""
            className="mt-2 min-h-11 w-full rounded-lg border border-line bg-surface-0 px-3"
          >
            <option value="" disabled>
              Selecciona
            </option>
            <option value="Startup">Startup</option>
            <option value="Business">Business</option>
            <option value="Partner">Partner / experto</option>
          </select>
        </label>
        <label className="block text-sm font-medium">
          Estado de constitución
          <select
            name="registrationStatus"
            defaultValue="Unknown"
            className="mt-2 min-h-11 w-full rounded-lg border border-line bg-surface-0 px-3"
          >
            <option value="Incorporated">Constituida</option>
            <option value="PreIncorporation">Pre-constitución</option>
            <option value="InTransition">En formalización</option>
            <option value="Unknown">No indicado</option>
          </select>
        </label>
        <label className="block text-sm font-medium">
          Etapa del negocio
          <input
            name="businessStage"
            maxLength={100}
            placeholder="Ej. preparando pre-seed, operación B2B"
            className="mt-2 min-h-11 w-full rounded-lg border border-line bg-surface-0 px-3"
          />
        </label>
        <label className="block text-sm font-medium">
          Empresa / etiqueta interna
          <input
            name="companyLabel"
            maxLength={120}
            placeholder="Opcional; usa etiqueta no identificable"
            className="mt-2 min-h-11 w-full rounded-lg border border-line bg-surface-0 px-3"
          />
        </label>
        <label className="block text-sm font-medium sm:col-span-2">
          Detonante de investigación
          <textarea
            name="researchTrigger"
            maxLength={500}
            placeholder="Solicitud concreta y reciente, sin datos sensibles"
            className="mt-2 min-h-20 w-full rounded-lg border border-line bg-surface-0 p-3"
          />
        </label>
        <label className="block text-sm font-medium sm:col-span-2">
          Fuente de reclutamiento
          <input
            name="recruitmentSource"
            maxLength={150}
            placeholder="Referencia, comunidad pública, evento..."
            className="mt-2 min-h-11 w-full rounded-lg border border-line bg-surface-0 px-3"
          />
        </label>
      </fieldset>
      <fieldset className="grid gap-5 border-t border-line pt-5 sm:grid-cols-2">
        <legend className="text-lg font-semibold">Contacto privado (opcional)</legend>
        <p className="text-sm leading-6 text-ink-muted sm:col-span-2">
          Estos datos se guardan en la base separada de contactos; no aparecen en notas, métricas ni
          exportaciones. Solo miembros autorizados pueden consultarlos.
        </p>
        <label className="block text-sm font-medium">
          Nombre
          <input
            name="contactName"
            maxLength={120}
            autoComplete="name"
            className="mt-2 min-h-11 w-full rounded-lg border border-line bg-surface-0 px-3"
          />
        </label>
        <label className="block text-sm font-medium">
          Correo
          <input
            name="email"
            type="email"
            maxLength={254}
            autoComplete="email"
            className="mt-2 min-h-11 w-full rounded-lg border border-line bg-surface-0 px-3"
          />
        </label>
        <label className="block text-sm font-medium">
          Teléfono
          <input
            name="phone"
            type="tel"
            maxLength={60}
            autoComplete="tel"
            className="mt-2 min-h-11 w-full rounded-lg border border-line bg-surface-0 px-3"
          />
        </label>
      </fieldset>
      {error ? (
        <p role="alert" className="text-sm text-danger-text">
          {error}
        </p>
      ) : null}
      {notice ? (
        <div
          role="status"
          className="rounded-lg border border-gold-300/30 bg-gold-soft p-3 text-sm text-gold-text"
        >
          <p>{notice}</p>
          <button
            type="button"
            className="mt-2 underline"
            onClick={() => router.push('/research-crm')}
          >
            Continuar sin contacto
          </button>
        </div>
      ) : null}
      <button
        type="submit"
        disabled={!key || busy}
        className="min-h-11 rounded-lg bg-brand-fill px-4 font-semibold text-on-brand hover:bg-brand-hover disabled:opacity-60"
      >
        {busy ? 'Guardando…' : 'Registrar participante'}
      </button>
    </form>
  );
}
