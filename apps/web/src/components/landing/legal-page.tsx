import type { Metadata } from 'next';
import Link from 'next/link';
import { cn } from '@fondealo/ui';
import type { Locale } from './content';
import { LandingShell } from './landing-page';
import { legal, LEGAL_PATHS, type LegalKind } from './legal';
import { LandingFooter, LandingHeader } from './sections';
import { frame, type } from './type';

export function legalMetadata(locale: Locale, kind: LegalKind): Metadata {
  const doc = legal[locale][kind];
  return {
    title: `${doc.title} — Fondealo`,
    description: doc.intro,
    alternates: {
      canonical: LEGAL_PATHS[locale][kind],
      languages: { 'es-PE': LEGAL_PATHS.es[kind], en: LEGAL_PATHS.en[kind] },
    },
  };
}

export function LegalPage({ locale, kind }: { locale: Locale; kind: LegalKind }) {
  const doc = legal[locale][kind];
  const home = locale === 'en' ? '/en' : '/';
  return (
    <LandingShell locale={locale}>
      <LandingHeader locale={locale} base={home} />
      <main id="main" tabIndex={-1} className="focus:outline-none">
        <article className={cn(frame, 'max-w-[760px] py-16 sm:py-24')}>
          <h1 className={cn(type.h2, 'text-l-ink')}>{doc.title}</h1>
          <p className={cn(type.meta, 'mt-3 text-l-mist')}>{doc.updated}</p>
          <p className={cn(type.lead, 'mt-8 text-l-ink')}>{doc.intro}</p>
          {doc.sections.map((s) => (
            <section key={s.heading} className="mt-10">
              <h2 className={cn(type.h3, 'text-l-ink')}>{s.heading}</h2>
              {s.body.map((para) => (
                <p key={para} className={cn(type.body, 'mt-3 text-l-mist')}>
                  {para}
                </p>
              ))}
            </section>
          ))}
          <Link
            href={home}
            className="mt-12 inline-flex min-h-11 items-center text-sm font-semibold text-l-aqua underline underline-offset-4"
          >
            {legal[locale].back}
          </Link>
        </article>
      </main>
      <LandingFooter locale={locale} base={home} />
    </LandingShell>
  );
}
