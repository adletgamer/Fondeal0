'use client';

import { Badge, Card, Container } from '@fondealo/ui';
import { COLLATERAL_CONFIG_V1, RiskBand, type Passport } from '@fondealo/types';
import { useAppLocale, useAppTranslation } from '@/components/app-locale-provider';
import { DataSourceBadge } from '@/components/data-source-badge';
import { ScoreBreakdown } from '@/components/score-breakdown';
import { PassportStudio } from '@/components/passport-studio';
import { DimensionDetails, ReadinessOverview, Roadmap } from '@/components/passport-readiness';
import { PROFILE_LABEL, type PassportReadiness } from '@/lib/passport-readiness';
import type { PassportTheme } from '@/lib/passport-theme';
import type { DataSource } from '@/lib/data/opportunities';
import { intlLocale } from '@/lib/app-copy';

export interface PassportPageViewProps {
  passport: Passport;
  source: Exclude<DataSource, 'unavailable'>;
  holder?: { name: string; place: string };
  theme: PassportTheme;
  explorerUrl?: string;
  readiness: PassportReadiness;
}

/** Business Passport screen: credential, readiness by dimension, roadmap, then repayment risk. */
export function PassportPageView({
  passport,
  source,
  holder,
  theme,
  explorerUrl,
  readiness,
}: PassportPageViewProps) {
  const t = useAppTranslation();
  return (
    <main className="bg-surface-0 pb-24">
      <Container className="py-10">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <h1 className="font-display text-3xl font-semibold text-ink [text-wrap:balance]">
              {t('Tu Pasaporte Empresarial')}
            </h1>
            <p className="mt-2 text-base text-ink-muted [text-wrap:pretty]">
              {t(
                'Lo que hoy respalda a tu empresa, de dónde viene cada dato y qué falta para fortalecerlo.',
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant={readiness.profile ? 'brand' : 'neutral'}>
              {t('Perfil: {p0}', {
                p0: readiness.profile ? PROFILE_LABEL[readiness.profile] : 'por confirmar',
              })}
            </Badge>
            <DataSourceBadge source={source} />
          </div>
        </header>

        <div className="grid items-start gap-8 lg:grid-cols-[380px_1fr]">
          <PassportStudio
            passport={passport}
            source={source}
            holder={holder}
            initialTheme={theme}
            explorerUrl={explorerUrl}
          />
          <ReadinessOverview readiness={readiness} />
        </div>

        <section aria-labelledby="dimensiones" className="mt-14">
          <h2 id="dimensiones" className="text-2xl font-semibold text-ink">
            {t('Qué respalda cada dimensión')}
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-ink-muted">
            {t(
              'Un dato declarado no es lo mismo que uno verificado. Aquí ves cada uno con su nivel de respaldo y lo que falta para subirlo.',
            )}
          </p>
          <div className="mt-6">
            <DimensionDetails readiness={readiness} />
          </div>
        </section>

        <section aria-label={t('Hoja de ruta')} className="mt-14">
          <Roadmap readiness={readiness} />
        </section>

        <section aria-labelledby="riesgo" className="mt-14">
          <h2 id="riesgo" className="text-2xl font-semibold text-ink">
            {t('Riesgo e historial de pagos')}
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-ink-muted">
            {t(
              'Hoy la banda de riesgo depende solo de tu historial de pagos en Fondealo. Las dimensiones de arriba todavía no la modifican.',
            )}
          </p>
          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <ScoreBreakdown passport={passport} />
            <BandTable current={passport.riskBand} />
          </div>
        </section>
      </Container>
    </main>
  );
}

function BandTable({ current }: { current: RiskBand }) {
  const t = useAppTranslation();
  const locale = intlLocale(useAppLocale());
  return (
    <Card className="p-6">
      <h3 className="text-lg font-medium text-ink">{t('Banda de riesgo y garantía')}</h3>
      <p className="mt-1 text-sm text-ink-muted">
        {t(
          'La misma tabla para todas las empresas: pagar a tiempo sube el puntaje, mejora la banda y reduce la garantía que pide el siguiente préstamo. Las tasas son referenciales.',
        )}
      </p>
      <ul className="mt-4 divide-y divide-line">
        {Object.values(RiskBand).map((band) => {
          const config = COLLATERAL_CONFIG_V1[band];
          const isCurrent = band === current;
          return (
            <li
              key={band}
              aria-current={isCurrent ? 'true' : undefined}
              className={`flex items-center justify-between px-3 py-3 ${isCurrent ? 'rounded-lg bg-brand-soft' : ''}`}
            >
              <span className="flex items-center gap-3">
                <span
                  className={`grid h-8 w-8 place-items-center rounded-lg text-sm font-semibold ${
                    isCurrent
                      ? 'bg-brand-fill text-on-brand'
                      : 'border border-line bg-surface-100 text-ink-muted'
                  }`}
                >
                  {band}
                </span>
                <span
                  className={`text-sm ${isCurrent ? 'font-medium text-ink' : 'text-ink-muted'}`}
                >
                  {isCurrent ? t('Tu banda actual') : t('Banda {p0}', { p0: band })}
                </span>
              </span>
              <span className="text-right">
                <span className="block text-sm font-medium text-ink">
                  {t('{p0} % de garantía', {
                    p0: (config.collateralRatioBps / 100).toLocaleString(locale),
                  })}
                </span>
                <span className="block text-xs text-ink-faint">
                  {t('Tasa anual referencial ~{p0} %', {
                    p0: (config.suggestedAprBps / 100).toLocaleString(locale, {
                      minimumFractionDigits: 1,
                      maximumFractionDigits: 1,
                    }),
                  })}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
