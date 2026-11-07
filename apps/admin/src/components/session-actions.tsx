'use client';

import { useEffect, useState } from 'react';
import { authClient } from '@/lib/auth/client';

export function SignOutButton() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <div className="text-right">
      <button
        type="button"
        className="min-h-10 whitespace-nowrap rounded-lg border border-line px-3 text-xs font-medium text-ink-muted transition-colors hover:border-line-strong hover:bg-surface-100 hover:text-ink disabled:opacity-50"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            const result = await authClient.signOut();
            if (result.error) setError('No se pudo cerrar la sesión.');
            else window.location.assign('/sign-in');
          } catch {
            setError('No se pudo cerrar la sesión.');
          } finally {
            setBusy(false);
          }
        }}
      >
        Cerrar sesión
      </button>
      {error ? (
        <p role="alert" className="text-xs text-danger-text">
          {error}
        </p>
      ) : null}
    </div>
  );
}

type SessionInfo = {
  id: string;
  token: string;
  createdAt: Date;
  expiresAt: Date;
  userAgent?: string | null;
  ipAddress?: string | null;
};

export function SessionManager() {
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [currentToken, setCurrentToken] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    const [list, current] = await Promise.all([authClient.listSessions(), authClient.getSession()]);
    if (list.error || !list.data || current.error || !current.data) {
      setMessage('No se pudieron cargar las sesiones.');
      return;
    }
    setSessions(list.data);
    setCurrentToken(current.data.session.token);
  }
  useEffect(() => {
    void load();
  }, []);

  async function revoke(token: string) {
    setBusy(true);
    const result = await authClient.revokeSession({ token });
    if (result.error) setMessage('No se pudo revocar la sesión.');
    else if (token === currentToken) window.location.assign('/sign-in');
    else await load();
    setBusy(false);
  }

  async function revokeOthers() {
    setBusy(true);
    const result = await authClient.revokeOtherSessions();
    if (result.error) setMessage('No se pudieron revocar las otras sesiones.');
    else await load();
    setBusy(false);
  }

  return (
    <div className="mt-6 space-y-4">
      <button
        type="button"
        disabled={busy || sessions.length < 2}
        onClick={() => void revokeOthers()}
        className="min-h-11 rounded-lg border border-line-strong px-4 text-sm disabled:opacity-50"
      >
        Cerrar las otras sesiones
      </button>
      <ul className="space-y-3">
        {sessions.map((session) => (
          <li
            key={session.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-100 p-4 text-sm"
          >
            <div>
              <p className="font-medium">
                {session.token === currentToken ? 'Esta sesión' : 'Otra sesión'}
              </p>
              <p className="mt-1 text-ink-muted">
                Iniciada {new Date(session.createdAt).toLocaleString('es-PE')} · Vence{' '}
                {new Date(session.expiresAt).toLocaleString('es-PE')}
              </p>
              <p className="mt-1 break-all text-xs text-ink-faint">
                {session.userAgent || 'Dispositivo no identificado'}
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void revoke(session.token)}
              className="min-h-11 rounded-lg border border-line-strong px-3 text-sm disabled:opacity-50"
            >
              Revocar
            </button>
          </li>
        ))}
      </ul>
      {message ? (
        <p role="status" className="text-sm text-danger-text">
          {message}
        </p>
      ) : null}
    </div>
  );
}
