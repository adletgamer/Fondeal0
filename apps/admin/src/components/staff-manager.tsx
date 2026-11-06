'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { inviteStaff, reissueStaffInvitation, updateStaffAccess } from '@/lib/auth/staff-actions';

const ROLES = [
  { value: 'Reviewer', label: 'Revisor' },
  { value: 'Approver', label: 'Aprobador' },
  { value: 'Admin', label: 'Administrador' },
] as const;
const field = 'rounded-lg border border-line-strong bg-surface-0 px-3 py-2 text-sm';

export function InviteStaffForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      await inviteStaff(new FormData(event.currentTarget));
      event.currentTarget.reset();
      setMessage('Invitación creada y enviada. Caduca en una hora.');
      router.refresh();
    } catch {
      setMessage(
        'No se pudo crear o entregar la invitación. Comprueba el correo y el estado del servicio.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={submit}
      className="mt-6 grid gap-3 rounded-xl border border-line bg-surface-100 p-4 sm:grid-cols-2"
    >
      <h2 className="text-lg font-semibold sm:col-span-2">Invitar personal</h2>
      <label className="grid gap-1 text-sm">
        Nombre
        <input className={field} name="name" minLength={2} maxLength={100} required />
      </label>
      <label className="grid gap-1 text-sm">
        Correo
        <input className={field} name="email" type="email" required />
      </label>
      <label className="grid gap-1 text-sm">
        Rol inicial
        <select className={field} name="role" required>
          {ROLES.map((role) => (
            <option key={role.value} value={role.value}>
              {role.label}
            </option>
          ))}
        </select>
      </label>
      <button
        className="min-h-11 rounded-lg bg-brand-fill px-4 font-semibold text-on-brand disabled:opacity-50"
        disabled={busy}
      >
        Enviar invitación
      </button>
      {message ? (
        <p role="status" className="text-sm sm:col-span-2">
          {message}
        </p>
      ) : null}
    </form>
  );
}

export function StaffAccessForm({
  targetId,
  roles,
  status,
  pending,
}: {
  targetId: string;
  roles: string[];
  status: string;
  pending: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      await updateStaffAccess(new FormData(event.currentTarget));
      setMessage('Acceso actualizado; las sesiones anteriores fueron revocadas.');
      router.refresh();
    } catch {
      setMessage(
        'No se pudo actualizar el acceso. Verifica permisos, separación de personas y sesión reciente.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="grid gap-2">
      <input type="hidden" name="targetId" value={targetId} />
      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">Roles</legend>
        {ROLES.map((role) => (
          <label key={role.value} className="inline-flex items-center gap-1 text-xs">
            <input
              type="checkbox"
              name="roles"
              value={role.value}
              defaultChecked={roles.includes(role.value)}
            />
            {role.label}
          </label>
        ))}
      </fieldset>
      <div className="flex items-center gap-2">
        <select name="status" className={field} defaultValue={status}>
          <option value="Active" disabled={pending}>
            Activo
          </option>
          <option value="Suspended">Suspendido</option>
          <option value="Revoked">Revocado</option>
        </select>
        <button
          className="min-h-10 rounded-lg border border-line-strong px-3 text-sm disabled:opacity-50"
          disabled={busy}
        >
          Guardar
        </button>
      </div>
      {message ? (
        <p role="status" className="text-xs">
          {message}
        </p>
      ) : null}
    </form>
  );
}

export function ReissueInvitationButton({ targetId }: { targetId: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function submit() {
    setBusy(true);
    try {
      const data = new FormData();
      data.set('targetId', targetId);
      await reissueStaffInvitation(data);
      setMessage('Enlace renovado y enviado.');
    } catch {
      setMessage('No se pudo reenviar la invitación.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <button
        type="button"
        className="mt-2 text-xs underline disabled:opacity-50"
        disabled={busy}
        onClick={() => void submit()}
      >
        Reenviar invitación
      </button>
      {message ? (
        <p role="status" className="text-xs">
          {message}
        </p>
      ) : null}
    </div>
  );
}
