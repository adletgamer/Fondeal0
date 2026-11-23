'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { authClient } from '@/lib/auth/client';

const field = 'mt-2 w-full rounded-lg border border-line-strong bg-surface-0 px-3 py-3 text-ink';

export function RequestPasswordReset() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      await authClient.requestPasswordReset({
        email,
        redirectTo: `${window.location.origin}/reset-password`,
      });
    } catch {
      // The response is deliberately identical for an unknown account or delivery failure.
    } finally {
      setBusy(false);
      setSent(true);
    }
  }
  return (
    <AuthCard title="Recuperar contraseña">
      <p className="text-sm text-ink-muted">
        Si existe una cuenta activa para ese correo, recibirás un enlace de recuperación.
        Restablecer la contraseña no desactiva el segundo factor.
      </p>
      {sent ? (
        <p role="status" className="mt-4 text-sm">
          Revisa tu correo. Si no recibes un enlace, contacta al responsable de seguridad.
        </p>
      ) : (
        <form className="mt-5 space-y-4" onSubmit={submit}>
          <label className="block text-sm">
            Correo de acceso
            <input
              className={field}
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <button
            className="min-h-11 w-full rounded-lg bg-brand-fill px-4 font-semibold text-on-brand disabled:opacity-50"
            disabled={busy}
          >
            Solicitar enlace
          </button>
        </form>
      )}
      <Link className="mt-5 block text-sm text-ink-muted underline" href="/sign-in">
        Volver al acceso
      </Link>
    </AuthCard>
  );
}

export function ResetPassword() {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== confirmation) {
      setMessage('Las contraseñas no coinciden.');
      return;
    }
    const token = new URLSearchParams(window.location.search).get('token');
    if (!token) {
      setMessage('El enlace es inválido o ha caducado.');
      return;
    }
    setBusy(true);
    try {
      const result = await authClient.resetPassword({ newPassword: password, token });
      setMessage(
        result.error
          ? 'El enlace es inválido o ha caducado.'
          : 'Contraseña actualizada. Inicia sesión y verifica tu segundo factor.',
      );
      if (!result.error) window.history.replaceState(null, '', '/reset-password');
    } catch {
      setMessage('No se pudo completar la solicitud. Inténtalo nuevamente.');
    } finally {
      setPassword('');
      setConfirmation('');
      setBusy(false);
    }
  }
  return (
    <AuthCard title="Nueva contraseña">
      <form className="mt-5 space-y-4" onSubmit={submit}>
        <label className="block text-sm">
          Contraseña nueva
          <input
            className={field}
            type="password"
            required
            minLength={12}
            maxLength={128}
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        <label className="block text-sm">
          Confirmar contraseña
          <input
            className={field}
            type="password"
            required
            minLength={12}
            maxLength={128}
            autoComplete="new-password"
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
          />
        </label>
        <button
          className="min-h-11 w-full rounded-lg bg-brand-fill px-4 font-semibold text-on-brand disabled:opacity-50"
          disabled={busy}
        >
          Actualizar contraseña
        </button>
      </form>
      {message ? (
        <p className="mt-4 text-sm" role="status">
          {message}
        </p>
      ) : null}
      <Link className="mt-5 block text-sm text-ink-muted underline" href="/sign-in">
        Volver al acceso
      </Link>
    </AuthCard>
  );
}

function AuthCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="grid min-h-screen place-items-center px-6 py-12">
      <div className="w-full max-w-md rounded-2xl border border-line bg-surface-100 p-8">
        <p className="font-brand text-lg font-semibold">Fondealo</p>
        <h1 className="mt-7 text-2xl font-semibold">{title}</h1>
        <div className="mt-4">{children}</div>
      </div>
    </main>
  );
}
