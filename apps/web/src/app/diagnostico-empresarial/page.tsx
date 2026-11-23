import type { Metadata } from 'next';
import { cn } from '@fondealo/ui';
import { LandingShell } from '@/components/landing/landing-page';
import { LandingFooter, LandingHeader } from '@/components/landing/sections';
import { frame } from '@/components/landing/type';
import { manrope } from '@/components/readiness/fonts';
import { ReadinessCheck } from '@/components/readiness/readiness-check';

const PATH = '/diagnostico-empresarial';
const title = 'Business Readiness Check | Organiza la información de tu empresa — Fondealo';
const description =
  'Evalúa cómo organizas la identidad, actividad, información financiera y evidencias de tu empresa. Realiza el diagnóstico gratuito de Fondealo.';

export const metadata: Metadata = {
  title,
  description,
  // One indexable URL: the result lives in client state, never in the URL.
  alternates: { canonical: PATH },
  openGraph: {
    title,
    description,
    url: PATH,
    siteName: 'Fondealo',
    locale: 'es_PE',
    type: 'website',
  },
  twitter: { card: 'summary_large_image', title, description },
};

/**
 * Public Business Readiness Check. No login, wallet, Business or KYB: a
 * self-assessment whose answers stay in the browser unless the visitor
 * registers for early access.
 */
export default function ReadinessPage() {
  return (
    <LandingShell locale="es">
      <div className={manrope.variable}>
        <LandingHeader locale="es" base="/" />
        <main id="main" tabIndex={-1} className="focus:outline-none">
          <section
            aria-label="Business Readiness Check"
            className={cn(frame, 'max-w-[800px] pb-24 pt-14 sm:pb-32 sm:pt-20')}
          >
            <ReadinessCheck />
          </section>
        </main>
        <LandingFooter locale="es" base="/" />
      </div>
    </LandingShell>
  );
}
