'use client';

import { Card } from '@fondealo/ui';
import {
  SCORE_DEFAULT_PENALTY,
  SCORE_LATE_PENALTY,
  previewOnTimeGain,
  type Passport,
} from '@fondealo/types';
import { useAppTranslation } from './app-locale-provider';
import { ShieldCheck, TrendingUp, XCircle } from './icons';

/**
 * The score is a deterministic on-chain function, not a black box — this
 * shows the exact rule that moves it next, computed with the same formula
 * `credit_score::preview()` runs (see docs/score-spec.md). No fabricated
 * "underwriting factors": every number here is real and auditable.
 */
export function ScoreBreakdown({ passport }: { passport: Passport }) {
  const t = useAppTranslation();
  const nextGain = previewOnTimeGain(passport.score, passport.onTimeStreak);

  const rows = [
    {
      icon: TrendingUp,
      label: 'Próximo pago a tiempo (préstamo fondeado por un inversionista)',
      value: `+${nextGain}`,
      tone: 'text-brand-text',
    },
    {
      icon: XCircle,
      label: 'Pago con atraso',
      value: `−${SCORE_LATE_PENALTY}`,
      tone: 'text-orange-600',
    },
    {
      icon: XCircle,
      label: 'Incumplimiento',
      value: `−${SCORE_DEFAULT_PENALTY}`,
      tone: 'text-danger-text',
    },
    {
      icon: ShieldCheck,
      label: 'Préstamo autofinanciado (no suma puntos)',
      value: '0',
      tone: 'text-ink-faint',
    },
  ];

  return (
    <Card className="p-6">
      <h3 className="text-lg font-medium text-ink">{t('Cómo se mueve tu puntaje')}</h3>
      <p className="mt-1 text-sm text-ink-muted">
        {t(
          'Con tu puntaje actual ({p0}) y tu racha ({p1}), el próximo pago a tiempo de un préstamo fondeado por un inversionista suma',
          { p0: passport.score, p1: passport.onTimeStreak },
        )}{' '}
        <strong className="font-semibold text-brand-text">
          {t('+{p0} puntos', { p0: nextGain })}
        </strong>
        . {t('Las subidas se achican cerca de 1000; las penalidades son fijas.')}
      </p>
      <ul className="mt-4 divide-y divide-line">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center gap-3 py-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-surface-200 text-ink-muted">
              <r.icon width={16} height={16} />
            </span>
            <span className="flex-1 text-sm text-ink">{t(r.label)}</span>
            <span className={`font-display text-sm font-semibold ${r.tone}`}>{r.value}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
