import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Container } from '@fondealo/ui';
import { ArrowRight } from '@/components/icons';
import { JourneyView } from '@/components/journey-view';
import { getSession } from '@/lib/auth/session';
import { getAppTranslator } from '@/lib/app-locale';
import { getInvestorPositions } from '@/lib/data/opportunities';
import { investorJourney } from '@/lib/investor-journey';
import { getWalletSummary } from '@/lib/wallet/ledger';

const ACTIVE_STATUSES = new Set(['Open', 'Funded', 'Active']);
export const dynamic = 'force-dynamic';

/**
 * Investor home: one message (the network is still being built) and one
 * action (explore test scenarios). The test portfolio is a two-figure summary
 * that links to its own page; rates and return figures are not shown here, so
 * the home never reads as a working investment platform.
 */
export default async function InvestHome() {
  const session = await getSession();
  if (!session?.stellarAddress) redirect('/onboarding');
  if (session.role !== 'Investor')
    redirect(session.role === 'Business' ? '/business' : '/onboarding');
  const t = await getAppTranslator();

  const [{ source, positions }, wallet] = await Promise.all([
    getInvestorPositions(session.stellarAddress),
    getWalletSummary(session.stellarAddress),
  ]);
  const activeCount = positions.filter((p) => ACTIVE_STATUSES.has(p.status)).length;
  const unavailable = t('No disponible');

  const figures = [
    {
      label: 'Saldo de prueba',
      value: wallet
        ? `${wallet.balanceUsdc.toLocaleString(t('__locale'), { maximumFractionDigits: 2 })} USDC`
        : unavailable,
    },
    {
      label: 'Escenarios en los que participas',
      value: source === 'unavailable' ? unavailable : activeCount.toLocaleString(t('__locale')),
    },
  ];

  return (
    <main className="pb-20">
      <Container className="py-8 sm:py-10">
        <header className="mb-6 sm:mb-8">
          <h1 className="text-balance font-display text-3xl font-semibold tracking-tight text-ink">
            {t('Tu espacio de inversionista')}
          </h1>
          <p className="mt-1 text-ink-muted">
            {t('Qué existe hoy y qué falta para invertir a través de Fondealo.')}
          </p>
        </header>

        <JourneyView journey={investorJourney()} t={t} />

        <section
          aria-labelledby="test-portfolio"
          className="mt-10 rounded-[1.5rem] border border-line bg-white p-5 sm:p-7"
        >
          <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-5">
            <div className="min-w-0">
              <h2 id="test-portfolio" className="text-lg font-semibold text-ink">
                {t('Tu cartera de prueba')}
              </h2>
              <p className="mt-1 max-w-md text-sm leading-relaxed text-ink-muted">
                {t('Un entorno de práctica para conocer cómo funcionará la plataforma.')}
              </p>
            </div>
            <dl className="flex flex-wrap gap-x-10 gap-y-4">
              {figures.map((f) => (
                <div key={f.label}>
                  <dt className="text-sm text-ink-muted">{t(f.label)}</dt>
                  <dd className="mt-1 text-xl font-semibold tabular-nums text-ink">{f.value}</dd>
                </div>
              ))}
            </dl>
          </div>
          <Link
            href="/invest/positions"
            className="mt-5 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-ink underline underline-offset-4 hover:text-brand-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          >
            {t('Ver mi cartera de prueba')}
            <ArrowRight width={16} height={16} aria-hidden />
          </Link>
        </section>
      </Container>
    </main>
  );
}
