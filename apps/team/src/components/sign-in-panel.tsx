'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { usePrivy } from '@privy-io/react-auth';
import { establishTeamSession } from '@/lib/auth/actions';

export function SignInPanel({ invitation }: { invitation?: string }) {
  const configured = Boolean(process.env.NEXT_PUBLIC_TEAM_PRIVY_APP_ID);
  if (!configured) return <SignInMessage invitation={invitation} />;
  return <PrivySignInPanel invitation={invitation} />;
}

function SignInMessage({ invitation }: { invitation?: string }) {
  return (
    <section className="w-full max-w-md rounded-2xl border border-line bg-surface-100 p-7 shadow-xl shadow-black/10">
      <div
        className="mb-7 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-soft text-xl font-bold text-brand-text"
        aria-hidden="true"
      >
        F
      </div>
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-text">
        Fondealo · equipo
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">Acceso privado</h1>
      <p className="mt-3 text-sm leading-6 text-ink-muted">
        Este espacio es solo para miembros invitados. La sesión y los permisos se verifican en el
        servidor.
      </p>
      {invitation ? (
        <p className="mt-4 rounded-lg border border-brand-line bg-brand-soft p-3 text-sm text-brand-text">
          Invitación detectada. Inicia sesión con el correo invitado.
        </p>
      ) : null}
      <p
        role="status"
        className="mt-6 rounded-lg border border-gold-300/30 bg-gold-soft p-3 text-sm text-gold-text"
      >
        El acceso aún no está configurado. Falta conectar la aplicación Privy exclusiva del equipo.
      </p>
    </section>
  );
}

function PrivySignInPanel({ invitation }: { invitation?: string }) {
  const router = useRouter();
  const auth = usePrivy();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const attempted = useRef(false);
  const [inviteToken, setInviteToken] = useState(invitation);
  const [inviteResolved, setInviteResolved] = useState(false);

  useEffect(() => {
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const token = fragment.get('invite');
    if (token) {
      setInviteToken(token.slice(0, 256));
      window.history.replaceState(null, '', window.location.pathname);
    }
    setInviteResolved(true);
  }, []);

  const verifySession = useCallback(async () => {
    setBusy(true);
    setError(null);
    attempted.current = true;
    try {
      const token = await auth.getAccessToken();
      if (!token) throw new Error('No se recibió un token de sesión.');
      const result = await establishTeamSession(token, inviteToken);
      if (!result.ok) throw new Error(result.error);
      router.replace('/');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo iniciar sesión.');
    } finally {
      setBusy(false);
    }
  }, [auth, inviteToken, router]);

  useEffect(() => {
    if (!inviteResolved || !auth.ready || !auth.authenticated || attempted.current) return;
    void verifySession();
  }, [auth.ready, auth.authenticated, inviteResolved, verifySession]);

  return (
    <section className="w-full max-w-md rounded-2xl border border-line bg-surface-100 p-7 shadow-xl shadow-black/10">
      <div
        className="mb-7 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-soft text-xl font-bold text-brand-text"
        aria-hidden="true"
      >
        F
      </div>
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-text">
        Fondealo · equipo
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">Acceso privado</h1>
      <p className="mt-3 text-sm leading-6 text-ink-muted">
        Este espacio es solo para miembros invitados. La sesión y los permisos se verifican en el
        servidor.
      </p>
      {inviteToken ? (
        <p className="mt-4 rounded-lg border border-brand-line bg-brand-soft p-3 text-sm text-brand-text">
          Invitación detectada. Inicia sesión con el correo invitado.
        </p>
      ) : null}
      <button
        type="button"
        disabled={!auth.ready || busy}
        onClick={() => {
          if (error && auth.authenticated) void verifySession();
          else auth.login();
        }}
        className="mt-6 min-h-12 w-full rounded-xl bg-brand-fill px-4 font-semibold text-on-brand transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy ? 'Verificando acceso…' : 'Continuar con correo'}
      </button>
      {error ? (
        <p role="alert" className="mt-4 text-sm text-danger-text">
          {error}
        </p>
      ) : null}
      <p className="mt-5 text-xs leading-5 text-ink-faint">
        No es suficiente con conocer el enlace. Solo una invitación vigente o el bootstrap inicial
        configurado puede habilitar una cuenta.
      </p>
    </section>
  );
}
