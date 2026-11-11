'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { Container } from '@fondealo/ui';
import { useAppTranslation } from '@/components/app-locale-provider';

/**
 * Any investor view that fails to load lands here instead of a blank page.
 * It says what happened in plain words, that nothing was lost, and offers one
 * way forward. The error itself is never shown: it may hold internal detail.
 */
export default function InvestError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useAppTranslation();
  useEffect(() => {
    console.error('[invest] view failed to load', error.digest ?? '');
  }, [error]);

  return (
    <main className="pb-20">
      <Container className="py-10">
        <section
          role="alert"
          className="mx-auto max-w-xl rounded-[1.75rem] border border-line bg-white p-6 sm:p-9"
        >
          <h1 className="text-balance text-2xl font-semibold tracking-tight text-ink">
            {t('No pudimos cargar esta vista')}
          </h1>
          <p className="mt-3 text-pretty leading-relaxed text-ink-muted">
            {t(
              'Es un problema nuestro, no de tu cuenta. Tus saldos de prueba no cambiaron. Vuelve a intentarlo en un momento.',
            )}
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
            <button
              type="button"
              onClick={reset}
              className="inline-flex min-h-11 items-center rounded-full bg-brand-fill px-6 text-sm font-semibold text-on-brand transition-colors hover:bg-brand-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
            >
              {t('Intentar de nuevo')}
            </button>
            <Link
              href="/invest"
              className="inline-flex min-h-11 items-center text-sm font-semibold text-ink underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
            >
              {t('Volver al inicio')}
            </Link>
          </div>
        </section>
      </Container>
    </main>
  );
}
