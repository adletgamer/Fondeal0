import { getAppTranslator } from '@/lib/app-locale';
import { redirect } from 'next/navigation';
import { Card, Container } from '@fondealo/ui';
import { COLLATERAL_CONFIG_V1, RiskBand, requiredCollateral } from '@fondealo/types';
import { BusinessJourneyView } from '@/components/business-journey';
import { DataSourceBadge } from '@/components/data-source-badge';
import { PassportV2 } from '@/components/passport-v2';
import { getBorrowerPassport, getBusinessOpportunities } from '@/lib/data/opportunities';
import { getSession } from '@/lib/auth/session';
import { getKybState } from '@/lib/data/kyb';
import { NOT_A_FINANCING_PROMISE } from '@/lib/application-status';
import { businessJourney, type JourneyTrack } from '@/lib/business-journey';
import { formatDateLima } from '@/lib/format';
import { getPassportTheme } from '@/lib/data/passport-theme';
import { getWalletSummary } from '@/lib/wallet/ledger';
import { BalanceCard } from '@/components/balance-card';
import { Calendar, Coins, Plus, ShieldCheck } from '@/components/icons';
import { getBusinessOnboardingState } from '@/lib/data/business-onboarding';

const BAND_ORDER = Object.values(RiskBand);
const ACTIVE_STATUSES = new Set(['Open', 'Funded', 'Active']);
const STATUS_LABEL: Record<string, string> = {
  Draft: 'Borrador',
  Open: 'Abierta',
  Funded: 'Financiada',
  Active: 'Activa',
  Repaid: 'Pagada',
  Defaulted: 'En mora',
  Cancelled: 'Cancelada',
};

const TRACK_LABEL: Record<JourneyTrack, string> = {
  startup: 'Ruta startup: verificación, Pasaporte y preparación de ronda.',
  sme: 'Ruta MYPE: verificación, Pasaporte y solicitud de financiamiento.',
  unknown: 'Tu ruta se define con el perfil de tu empresa.',
};

export const dynamic = 'force-dynamic';

export default async function BusinessDashboard() {
  // Pages validate before querying because layouts and pages can render in
  // parallel; a layout redirect alone cannot protect server-rendered data.
  const session = await getSession();
  if (!session?.stellarAddress) redirect('/onboarding');
  if (session.role !== 'Business')
    redirect(session.role === 'Investor' ? '/invest' : '/onboarding');
  const t = await getAppTranslator();

  const address = session.stellarAddress;
  const [onboarding, kyb] = await Promise.all([
    getBusinessOnboardingState(session),
    getKybState(address),
  ]);
  const eligible = kyb?.eligible === true;
  const [wallet, theme] = await Promise.all([
    getWalletSummary(address),
    eligible ? getPassportTheme(address) : Promise.resolve(null),
  ]);
  const holder = kyb?.legalName
    ? { name: kyb.legalName, place: [kyb.country, kyb.sector].filter(Boolean).join(' · ') }
    : undefined;

  const [{ source: passportSource, passport }, { source: loansSource, opportunities }] =
    await Promise.all([getBorrowerPassport(address), getBusinessOpportunities(address)]);

  const activeLoans = opportunities.filter((o) => ACTIVE_STATUSES.has(o.status));
  // Money and credit tiles only make sense once there is something to show:
  // a verified business, or obligations that already exist.
  const hasObligations = opportunities.length > 0;
  const totalCollateralLocked = activeLoans.reduce(
    (sum, o) => sum + Number(requiredCollateral(o.amount, o.riskBand)),
    0,
  );
  const nextDue = activeLoans
    .filter((o) => o.status === 'Active' && o.dueAt !== undefined)
    .map((o) => ({ opportunity: o, dueAt: o.dueAt! }))
    .sort((a, b) => a.dueAt - b.dueAt)[0];

  const currentRatioBps =
    eligible && passport ? COLLATERAL_CONFIG_V1[passport.riskBand].collateralRatioBps : null;
  const bandIndex = passport ? BAND_ORDER.indexOf(passport.riskBand) : -1;
  const nextBand = bandIndex > 0 ? BAND_ORDER[bandIndex - 1] : null;
  const nextRatioBps = nextBand ? COLLATERAL_CONFIG_V1[nextBand].collateralRatioBps : null;

  const journey = businessJourney(onboarding, kyb);
  const companyName = kyb?.legalName ?? onboarding.initial?.legalName ?? t('Tu empresa');

  return (
    <>
      <main className="pb-20">
        <Container className="py-10">
          <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-balance font-display text-3xl font-semibold tracking-tight text-ink">
                {companyName}
              </h1>
              <p className="mt-1 text-ink-muted">{t(TRACK_LABEL[journey.track])}</p>
            </div>
            {eligible ? (
              <a
                href="/business/new"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line-strong px-4 text-sm font-semibold text-ink hover:bg-surface-100"
              >
                <Plus width={14} height={14} aria-hidden /> {t('Nueva solicitud')}
              </a>
            ) : null}
          </header>

          <BusinessJourneyView journey={journey} t={t} />

          <p className="mb-10 mt-4 max-w-3xl text-xs leading-relaxed text-ink-faint">
            {t(NOT_A_FINANCING_PROMISE)}
          </p>

          {eligible || hasObligations ? <BalanceCard summary={wallet} className="mb-6" /> : null}

          <div className={eligible ? 'grid gap-6 lg:grid-cols-[380px_1fr]' : 'grid gap-6'}>
            {eligible && theme && passport ? (
              <PassportV2
                passport={passport}
                source={passportSource}
                theme={theme}
                holder={holder}
                explorerUrl={
                  passportSource === 'chain'
                    ? `https://stellar.expert/explorer/testnet/account/${passport.business}`
                    : undefined
                }
              />
            ) : eligible ? (
              <Card className="p-6 text-sm text-slate-600" role="status">
                {t(
                  'El Pasaporte no está disponible en este momento. Vuelve a intentarlo más tarde.',
                )}
              </Card>
            ) : null}

            {loansSource === 'unavailable' ? (
              <Card className="p-6 text-sm text-amber-700" role="status">
                {t('Business financing data is unavailable while chain reconciliation is pending.')}
              </Card>
            ) : eligible || hasObligations ? (
              <div className="grid content-start gap-6">
                <div className={`grid gap-4 ${eligible ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
                  <Card className="p-5">
                    <div className="flex items-center gap-2 text-slate-500">
                      <Coins width={16} height={16} />
                      <span className="text-xs font-semibold uppercase tracking-wide">
                        {t('Garantía bloqueada')}
                      </span>
                    </div>
                    <div className="mt-2 font-display text-2xl font-bold text-slate-900">
                      {totalCollateralLocked.toLocaleString(t('__locale'))} USDC
                    </div>
                  </Card>
                  <Card className="p-5">
                    <div className="flex items-center gap-2 text-slate-500">
                      <Calendar width={16} height={16} />
                      <span className="text-xs font-semibold uppercase tracking-wide">
                        {t('Próximo pago')}
                      </span>
                    </div>
                    <div className="mt-2 font-display text-2xl font-bold text-slate-900">
                      {nextDue
                        ? formatDateLima(nextDue.dueAt * 1000, 'medium', t('__locale'))
                        : '—'}
                    </div>
                  </Card>
                  {eligible && currentRatioBps !== null ? (
                    <Card className="p-5">
                      <div className="flex items-center gap-2 text-slate-500">
                        <ShieldCheck width={16} height={16} />
                        <span className="text-xs font-semibold uppercase tracking-wide">
                          {t('Garantía requerida')}
                        </span>
                      </div>
                      <div className="mt-2 font-display text-2xl font-bold text-slate-900">
                        {currentRatioBps / 100}
                        {t('% del monto')}
                      </div>
                      {nextBand && nextRatioBps !== null ? (
                        <p className="mt-1 text-xs text-slate-600">
                          {t('En la banda')} {nextBand} {t('sería')} {nextRatioBps / 100}%.
                        </p>
                      ) : (
                        <p className="mt-1 text-xs text-emerald-600">
                          {t('Ya estás en la mejor banda.')}
                        </p>
                      )}
                    </Card>
                  ) : null}
                </div>

                <Card className="p-6">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg font-semibold text-slate-900">
                        {t('Tus solicitudes')}
                      </h2>
                      {opportunities.length > 0 ? <DataSourceBadge source={loansSource} /> : null}
                    </div>
                    {eligible ? (
                      <a
                        href="/business/new"
                        className="text-sm font-medium text-brand-600 hover:underline"
                      >
                        {t('+ Nueva solicitud')}
                      </a>
                    ) : null}
                  </div>
                  {opportunities.length === 0 ? (
                    <p className="text-sm text-slate-600">{t('Aún no tienes solicitudes.')}</p>
                  ) : (
                    <ul className="divide-y divide-slate-100">
                      {opportunities.map((o) => (
                        <li key={o.id} className="flex items-center justify-between gap-3 py-3">
                          <div className="min-w-0">
                            <a
                              href={`/business/loans/${o.id}`}
                              className="truncate text-sm font-medium text-slate-800 hover:text-brand-700 hover:underline"
                            >
                              {o.title}
                            </a>
                            <div className="text-xs text-slate-500">
                              {Number(o.funded).toLocaleString(t('__locale'))} /{' '}
                              {Number(o.amount).toLocaleString(t('__locale'))} {t('USDC &nbsp;·')}{' '}
                              {o.termDays} {t('días ·')}{' '}
                              {(o.aprBps / 100).toLocaleString(t('__locale'), {
                                minimumFractionDigits: 1,
                                maximumFractionDigits: 1,
                              })}
                              {t('% anual')}
                            </div>
                          </div>
                          <span className="shrink-0 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600">
                            {t(STATUS_LABEL[o.status] ?? o.status)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </div>
            ) : null}
          </div>
        </Container>
      </main>
    </>
  );
}
