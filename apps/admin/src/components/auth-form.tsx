'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { authClient } from '@/lib/auth/client';

const field =
  'mt-1 w-full rounded-lg border border-line-strong bg-surface-0 px-3 py-3 text-ink outline-none focus:border-brand-fill';

export function SignInForm() {
  const [stage, setStage] = useState<'password' | 'challenge' | 'enroll' | 'backup'>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [backupMode, setBackupMode] = useState(false);
  const [totpURI, setTotpURI] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await authClient.signIn.email({ email, password, rememberMe: false });
      if (result.error || !result.data) {
        setError('No se pudo iniciar sesión. Comprueba tus datos e inténtalo nuevamente.');
      } else if ('twoFactorRedirect' in result.data && result.data.twoFactorRedirect) {
        setPassword('');
        setStage('challenge');
      } else {
        const setup = await authClient.twoFactor.enable({ password, method: 'totp' });
        setPassword('');
        if (setup.error || !setup.data || !('totpURI' in setup.data)) {
          setError('No se pudo iniciar la configuración de 2FA. Vuelve a ingresar.');
          await authClient.signOut();
        } else {
          setTotpURI(setup.data.totpURI);
          setBackupCodes(setup.data.backupCodes);
          setStage('enroll');
        }
      }
    } catch {
      setError('No se pudo conectar con el servicio de acceso.');
    } finally {
      setBusy(false);
    }
  }

  async function submitCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result =
        stage === 'challenge' && backupMode
          ? await authClient.twoFactor.verifyBackupCode({ code, trustDevice: false })
          : await authClient.twoFactor.verifyTotp({ code, trustDevice: false });
      setCode('');
      if (result.error) {
        setError('Código inválido o caducado. Compruébalo e inténtalo nuevamente.');
      } else if (stage === 'enroll') {
        setTotpURI('');
        setStage('backup');
      } else {
        window.location.assign('/account');
      }
    } catch {
      setError('No se pudo verificar el código. Inténtalo nuevamente.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="w-full max-w-md rounded-2xl border border-line bg-surface-100 p-6 shadow-xl shadow-black/10 sm:p-9">
      <div className="flex items-center justify-between gap-3">
        <p className="font-brand text-lg font-semibold tracking-tight">Administración</p>
        <span className="rounded-full border border-brand-line bg-brand-soft px-2.5 py-1 text-[11px] font-semibold text-brand-text">
          Privado
        </span>
      </div>
      <p className="mt-2 text-sm text-ink-muted">Ingresa con tu cuenta de personal.</p>
      <div
        className="mt-8 flex gap-1.5"
        aria-label={stage === 'password' ? 'Paso 1 de 2' : 'Paso 2 de 2'}
      >
        <span className="h-1 flex-1 rounded-full bg-brand-fill" />
        <span
          className={`h-1 flex-1 rounded-full ${stage === 'password' ? 'bg-surface-200' : 'bg-brand-fill'}`}
        />
      </div>
      <h1 className="mt-5 font-brand text-2xl font-semibold tracking-tight">
        {stage === 'password'
          ? 'Iniciar sesión'
          : stage === 'challenge'
            ? 'Verifica tu identidad'
            : stage === 'enroll'
              ? 'Configura tu autenticador'
              : 'Guarda tus códigos de respaldo'}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-ink-muted">
        {stage === 'password'
          ? 'Usa el correo y la contraseña de tu cuenta.'
          : stage === 'challenge'
            ? 'Introduce el código de tu autenticador para continuar.'
            : stage === 'enroll'
              ? 'Protege tu cuenta con un segundo factor.'
              : 'Conserva estos códigos para recuperar tu acceso.'}
      </p>

      {stage === 'password' ? (
        <form className="mt-6 space-y-4" onSubmit={submitPassword}>
          <label className="block text-sm">
            Correo de acceso
            <input
              className={field}
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label className="block text-sm">
            Contraseña
            <input
              className={field}
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          <button
            className="min-h-11 w-full rounded-lg bg-brand-fill px-4 font-semibold text-on-brand disabled:opacity-50"
            disabled={busy}
          >
            {busy ? 'Verificando…' : 'Continuar'}
          </button>
          <Link
            href="/forgot-password"
            className="block text-center text-sm text-ink-muted underline"
          >
            Recuperar contraseña
          </Link>
        </form>
      ) : null}

      {stage === 'enroll' ? (
        <p className="mt-4 text-sm text-ink-muted">
          Agrega Fondealo Admin en tu aplicación de autenticación. Introduce esta clave manualmente
          y verifica el código de seis dígitos. No compartas la clave.
          <span className="mt-3 block break-all rounded-lg bg-surface-0 p-3 font-mono text-ink">
            {new URL(totpURI).searchParams.get('secret')}
          </span>
        </p>
      ) : null}

      {stage === 'challenge' || stage === 'enroll' ? (
        <form className="mt-5 space-y-4" onSubmit={submitCode}>
          <label className="block text-sm">
            {backupMode && stage === 'challenge' ? 'Código de respaldo' : 'Código del autenticador'}
            <input
              className={field}
              type="text"
              inputMode={backupMode ? 'text' : 'numeric'}
              autoComplete="one-time-code"
              required
              value={code}
              onChange={(event) => setCode(event.target.value.trim())}
            />
          </label>
          <button
            className="min-h-11 w-full rounded-lg bg-brand-fill px-4 font-semibold text-on-brand disabled:opacity-50"
            disabled={busy}
          >
            {busy ? 'Verificando…' : 'Verificar'}
          </button>
          {stage === 'challenge' ? (
            <button
              type="button"
              className="w-full text-sm text-ink-muted underline"
              onClick={() => {
                setBackupMode(!backupMode);
                setCode('');
              }}
            >
              {backupMode ? 'Usar autenticador' : 'Usar un código de respaldo'}
            </button>
          ) : null}
        </form>
      ) : null}

      {stage === 'backup' ? (
        <div className="mt-5 space-y-4 text-sm">
          <p className="text-ink-muted">
            Guárdalos en un lugar seguro. Cada código se utiliza una sola vez. No se mostrarán
            nuevamente en este flujo.
          </p>
          <ul className="grid grid-cols-2 gap-2 rounded-lg bg-surface-0 p-4 font-mono">
            {backupCodes.map((backup) => (
              <li key={backup}>{backup}</li>
            ))}
          </ul>
          <button
            className="min-h-11 w-full rounded-lg bg-brand-fill px-4 font-semibold text-on-brand"
            onClick={() => window.location.assign('/account')}
          >
            Ya los guardé
          </button>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="mt-4 text-sm text-danger-text">
          {error}
        </p>
      ) : null}
      {stage === 'challenge' ? (
        <p className="mt-5 text-xs text-ink-faint">
          Si perdiste el autenticador y los códigos, solicita recuperación manual al responsable de
          seguridad.
        </p>
      ) : null}
    </div>
  );
}
