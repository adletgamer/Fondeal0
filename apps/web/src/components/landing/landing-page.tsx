import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { cn } from '@fondealo/ui';
import { content, type Locale } from './content';
import { sora, soraExt } from './fonts';
import { RevealMotion } from './reveal-motion';
import {
  Capital,
  EarlyAccess,
  Faq,
  Hero,
  Journeys,
  LandingFooter,
  LandingHeader,
  Platform,
  Steps,
  Trust,
  Why,
} from './sections';

const SITE = 'https://www.fondealo.xyz';

const META: Record<Locale, { title: string; description: string; path: string; og: string }> = {
  es: {
    title: 'Fondealo — Tu empresa tiene potencial. Hazlo visible.',
    description:
      'Construye el Business Passport de tu empresa: identidad, actividad y evidencia en un solo registro, listo para buscar financiamiento o una ronda de inversión. Solicita acceso anticipado.',
    path: '/',
    og: 'es_PE',
  },
  en: {
    title: 'Fondealo — Your company has potential. Make it visible.',
    description:
      'Build your company’s Business Passport: identity, activity and evidence in one record, ready to seek financing or an investment round. Request early access.',
    path: '/en',
    og: 'en_US',
  },
};

export function landingMetadata(locale: Locale): Metadata {
  const m = META[locale];
  return {
    title: m.title,
    description: m.description,
    alternates: { canonical: m.path, languages: { 'es-PE': '/', en: '/en', 'x-default': '/' } },
    openGraph: {
      title: m.title,
      description: m.description,
      url: m.path,
      siteName: 'Fondealo',
      locale: m.og,
      type: 'website',
    },
    twitter: { card: 'summary_large_image', title: m.title, description: m.description },
  };
}

/** Organization + WebSite only: no ratings, offers or claims to mark up. */
function StructuredData({ locale }: { locale: Locale }) {
  const data = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${SITE}/#organization`,
        name: 'Fondealo',
        url: SITE,
        logo: `${SITE}/orbital-badge.png`,
      },
      {
        '@type': 'WebSite',
        '@id': `${SITE}/#website`,
        url: SITE,
        name: 'Fondealo',
        inLanguage: locale === 'en' ? 'en' : 'es-PE',
        publisher: { '@id': `${SITE}/#organization` },
      },
    ],
  };
  return (
    <script
      type="application/ld+json"
      // Static, server-built JSON with no user input.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}

/** Shell shared by the landing and its legal pages: palette, type, skip link. */
export function LandingShell({ locale, children }: { locale: Locale; children: ReactNode }) {
  const t = content[locale];
  return (
    <div
      lang={t.lang}
      className={cn(sora.variable, soraExt.variable, 'landing min-h-screen font-sans')}
    >
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-l-ink px-4 py-3 text-l-midnight focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        {t.skip}
      </a>
      {children}
    </div>
  );
}

/**
 * Public landing. Server-rendered and readable without JavaScript; the client
 * islands are the mobile menu, the waitlist form and the scroll reveal.
 */
export function LandingPage({ locale }: { locale: Locale }) {
  return (
    <LandingShell locale={locale}>
      <StructuredData locale={locale} />
      <LandingHeader locale={locale} />
      <main id="main" tabIndex={-1} className="focus:outline-none">
        <Hero locale={locale} />
        <Why locale={locale} />
        <Platform locale={locale} />
        <Journeys locale={locale} />
        <Steps locale={locale} />
        <Trust locale={locale} />
        <Capital locale={locale} />
        <Faq locale={locale} />
        <EarlyAccess locale={locale} />
      </main>
      <LandingFooter locale={locale} />
      <RevealMotion />
    </LandingShell>
  );
}
