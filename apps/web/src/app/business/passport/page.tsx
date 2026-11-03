import { getAppTranslator } from '@/lib/app-locale';
import { redirect } from 'next/navigation';
import { Card, Container } from '@fondealo/ui';
import { COLLATERAL_CONFIG_V1, RiskBand } from '@fondealo/types';
import { DataSourceBadge } from '@/components/data-source-badge';
import { ScoreBreakdown } from '@/components/score-breakdown';
import { getBorrowerPassport } from '@/lib/data/opportunities';
import { getSession } from '@/lib/auth/session';
import { getKybState } from '@/lib/data/kyb';
import { getPassportTheme } from '@/lib/data/passport-theme';
import { PassportStudio } from '@/components/passport-studio';
import { FileCheck, Repeat, TrendingUp } from '@/components/icons';

export const dynamic = 'force-dynamic';

export default async function BusinessPassportPage() {
  const session = await getSession();
  if (!session?.stellarAddress) redirect('/onboarding');
  if (session.role !== 'Business')
    redirect(session.role === 'Investor' ? '/invest' : '/onboarding');
  const t = await getAppTranslator();

  const kyb = await getKybState(session.stellarAddress);
  if (!kyb?.eligible) redirect('/business/verify');
  const address = session.stellarAddress;
  const [{ source, passport }, theme] = await Promise.all([
    getBorrowerPassport(address),
    getPassportTheme(address),
  ]);
  if (!passport) {
    return (
      <main className="bg-slate-50 pb-20">
        <Container className="py-10">
          <Card className="p-6" role="status">
            {t('El Pasaporte no está disponible en este momento. Vuelve a intentarlo más tarde.')}
          </Card>
        </Container>
      </main>
    );
  }
  const holder = kyb?.legalName
    ? { name: kyb.legalName, place: [kyb.country, kyb.sector].filter(Boolean).join(' · ') }
    : undefined;

  return (
    <>
      <main className="bg-slate-50 pb-20">
        <Container className="py-10">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="font-display text-3xl font-bold text-slate-900">
                {t('Your reputation')}
              </h1>
              <p className="mt-1 text-slate-500">
                {t(
                  'What raised your score, and exactly what lowers your next collateral requirement.',
                )}
              </p>
            </div>
            <DataSourceBadge source={source} />
          </div>

          <PassportStudio
            passport={passport}
            source={source}
            holder={holder}
            initialTheme={theme}
            explorerUrl={
              source === 'chain'
                ? `https://stellar.expert/explorer/testnet/account/${passport.business}`
                : undefined
            }
          />

          <div className="mt-6">
            <div className="grid gap-6 lg:grid-cols-2">
              <ScoreBreakdown passport={passport} />

              <Card className="p-6">
                <h2 className="mb-4 text-lg font-semibold text-slate-900">
                  {t('Score → collateral, band by band')}
                </h2>
                <p className="mb-4 text-sm text-slate-500">
                  {t(
                    'This is the whole flywheel: repay on time → score rises → your band improves → the next loan needs less locked capital. Nothing here is negotiable or discretionary — it&apos;s the same table every business reads from.',
                  )}
                </p>
                <div className="divide-y divide-slate-100">
                  {Object.values(RiskBand).map((band) => {
                    const config = COLLATERAL_CONFIG_V1[band];
                    const isCurrent = band === passport.riskBand;
                    return (
                      <div
                        key={band}
                        className={`flex items-center justify-between py-3 ${isCurrent ? 'rounded-lg bg-brand-50/60 px-3' : 'px-3'}`}
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className={`grid h-8 w-8 place-items-center rounded-lg text-sm font-bold ${
                              isCurrent
                                ? 'bg-brand-fill text-on-brand'
                                : 'border border-slate-200 bg-white text-slate-500'
                            }`}
                          >
                            {band}
                          </span>
                          <span className="text-sm text-slate-600">
                            {isCurrent ? t('Your current band') : t('Band {p0}', { p0: band })}
                          </span>
                        </div>
                        <div className="text-right">
                          <div className="text-sm font-semibold text-slate-800">
                            {config.collateralRatioBps / 100}
                            {t('% collateral')}
                          </div>
                          <div className="text-xs text-slate-400">
                            ~
                            {(config.suggestedAprBps / 100).toLocaleString(t('__locale'), {
                              minimumFractionDigits: 1,
                              maximumFractionDigits: 1,
                            })}
                            {t('% APR')}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>

              <Card className="p-6">
                <h2 className="mb-4 text-lg font-semibold text-slate-900">
                  {t('Reputation journey')}
                </h2>
                <ol className="space-y-4">
                  {[
                    {
                      icon: FileCheck,
                      t: 'KYB accepted · Passport issued',
                      s: 'Score started at 500 (band C)',
                    },
                    {
                      icon: TrendingUp,
                      t: t('{p0} of {p1} loans repaid on time', {
                        p0: passport.loansRepaid,
                        p1: passport.loansTotal,
                      }),
                      s: t('Current streak: {p0}', { p0: passport.onTimeStreak }),
                    },
                    {
                      icon: Repeat,
                      t: 'Next loan',
                      s: 'Every on-time, investor-funded repayment compounds — see the breakdown above.',
                    },
                  ].map((e, i) => (
                    <li key={i} className="flex gap-3">
                      <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600">
                        <e.icon width={16} height={16} />
                      </span>
                      <span>
                        <span className="block text-sm font-medium text-slate-800">{t(e.t)}</span>
                        <span className="block text-xs text-slate-500">{t(e.s)}</span>
                      </span>
                    </li>
                  ))}
                </ol>
              </Card>
            </div>
          </div>
        </Container>
      </main>
    </>
  );
}
