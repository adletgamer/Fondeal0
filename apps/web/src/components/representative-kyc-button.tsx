'use client';

import { useState, useTransition } from 'react';
import { startRepresentativeKyc } from '@/lib/actions/representative-kyc';

/** Sends the legal representative to the provider's hosted identity check. */
export function RepresentativeKycButton({
  labels,
}: {
  labels: { title: string; body: string; action: string; pending: string };
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <section className="mx-auto mb-6 max-w-2xl rounded-2xl border border-slate-200 bg-white p-6">
      <h2 className="font-display text-lg font-semibold text-slate-900">{labels.title}</h2>
      <p className="mt-1 text-sm text-slate-600">{labels.body}</p>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setError(null);
            const result = await startRepresentativeKyc();
            if (result.ok) window.location.assign(result.url);
            else setError(result.error);
          })
        }
        className="mt-4 inline-flex h-11 items-center rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white transition-colors hover:bg-slate-700 disabled:opacity-60"
      >
        {pending ? labels.pending : labels.action}
      </button>
      {error ? (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
      ) : null}
    </section>
  );
}
