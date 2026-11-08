'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';

export default function ActivatePage() {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [message, setMessage] = useState('');
  const [activated, setActivated] = useState(false);

  async function activate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== confirmation) {
      setMessage('Las contraseñas no coinciden.');
      return;
    }
    const token = new URLSearchParams(window.location.search).get('token');
    const response = await fetch('/api/admin-activation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, password }),
    });
    window.history.replaceState(null, '', '/activate');
    setPassword('');
    setConfirmation('');
    setActivated(response.ok);
    setMessage(
      response.ok
        ? 'Cuenta activada. Inicia sesión para configurar tu autenticador.'
        : 'El enlace no es válido o ha expirado. Solicita una nueva invitación.',
    );
  }

  return (
    <main className="mx-auto grid min-h-screen max-w-md content-center gap-4 px-6">
      <p className="font-brand text-lg font-semibold">Fondealo</p>
      <h1 className="text-2xl font-semibold">Activar cuenta Admin</h1>
      <p>Define una contraseña personal de al menos 12 caracteres.</p>
      {activated ? null : (
        <form className="grid gap-3" onSubmit={activate}>
          <label htmlFor="password">Contraseña</label>
          <input
            id="password"
            type="password"
            autoComplete="new-password"
            minLength={12}
            maxLength={128}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <label htmlFor="confirmation">Confirmar contraseña</label>
          <input
            id="confirmation"
            type="password"
            autoComplete="new-password"
            minLength={12}
            maxLength={128}
            required
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
          />
          <button type="submit">Activar</button>
        </form>
      )}
      <p role="status">{message}</p>
      {activated ? (
        <Link href="/sign-in" className="font-medium underline underline-offset-4">
          Ir a iniciar sesión
        </Link>
      ) : null}
    </main>
  );
}
