'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { setAppLocale } from '@/lib/actions/app-locale';
import type { AppLocale } from '@/lib/app-copy';

/**
 * Offers the other language once, to a visitor whose country or browser
 * suggests it and who has not chosen yet. Both buttons save a choice, so it
 * does not come back. Written in the suggested language, with the keep
 * option in the current one, so either reader understands one of them.
 */
const COPY: Record<AppLocale, { question: string; accept: string; keep: string; region: string }> =
  {
    en: {
      question: 'Would you prefer Fondealo in English?',
      accept: 'Switch to English',
      keep: 'Seguir en español',
      region: 'Language suggestion',
    },
    es: {
      question: '¿Prefieres ver Fondealo en español?',
      accept: 'Cambiar a español',
      keep: 'Keep English',
      region: 'Sugerencia de idioma',
    },
  };

export function LocaleSuggestion({
  suggested,
  current,
}: {
  suggested: AppLocale;
  current: AppLocale;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [hidden, setHidden] = useState(false);
  if (hidden || suggested === current) return null;
  const copy = COPY[suggested];

  const choose = (locale: AppLocale) =>
    startTransition(async () => {
      try {
        await setAppLocale(locale);
      } finally {
        setHidden(true);
        router.refresh();
      }
    });

  return (
    <aside
      aria-label={copy.region}
      className="border-b border-line bg-surface-100 px-4 py-3 text-sm text-ink"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2">
        <p lang={suggested} className="mr-auto font-medium">
          {copy.question}
        </p>
        <button
          type="button"
          lang={suggested}
          disabled={pending}
          onClick={() => choose(suggested)}
          className="inline-flex min-h-11 items-center rounded-full bg-brand-fill px-4 font-semibold text-on-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring disabled:opacity-60"
        >
          {copy.accept}
        </button>
        <button
          type="button"
          lang={current}
          disabled={pending}
          onClick={() => choose(current)}
          className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-4 font-semibold text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring disabled:opacity-60"
        >
          {copy.keep}
        </button>
      </div>
    </aside>
  );
}
