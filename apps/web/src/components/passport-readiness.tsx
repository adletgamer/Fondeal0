'use client';

import { Card } from '@fondealo/ui';
import {
  PROVENANCE_LABEL,
  PROVENANCE_ORDER,
  type DimensionReadiness,
  type PassportReadiness,
  type ProvenanceLevel,
} from '@/lib/passport-readiness';
import { useAppTranslation } from './app-locale-provider';

/**
 * Readiness layer of the Business Passport (ADR-0013). Static apart from the
 * language: what it shows comes from `buildPassportReadiness`, which never
 * upgrades evidence. Level is always written out in words; the meter only
 * reinforces it.
 */

function rank(level: ProvenanceLevel | null): number {
  return level ? PROVENANCE_ORDER.indexOf(level) + 1 : 0;
}

export function ProvenanceMeter({
  level,
  className = '',
}: {
  level: ProvenanceLevel | null;
  className?: string;
}) {
  const filled = rank(level);
  return (
    <span className={`flex items-center gap-1 ${className}`} aria-hidden>
      {PROVENANCE_ORDER.map((l, i) => (
        <span
          key={l}
          className={`h-1.5 w-5 rounded-full ${i < filled ? 'bg-brand-fill' : 'bg-line-strong/35'}`}
        />
      ))}
    </span>
  );
}

function LevelText({ level }: { level: ProvenanceLevel | null }) {
  const t = useAppTranslation();
  return (
    <span className={`text-xs font-medium ${level ? 'text-brand-text' : 'text-ink-faint'}`}>
      {t(level ? PROVENANCE_LABEL[level] : 'Sin evidencia registrada')}
    </span>
  );
}

/** Compact five-row summary that sits next to the credential. */
export function ReadinessOverview({ readiness }: { readiness: PassportReadiness }) {
  const t = useAppTranslation();
  return (
    <Card className="p-6 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-md">
          <h2 className="text-xl font-semibold text-ink">{t('Preparación por dimensión')}</h2>
          <p className="mt-1 text-sm text-ink-muted">
            {t(
              'Cada dimensión muestra el respaldo más fuerte que tiene hoy, de lo que tu empresa declara a lo que se comprueba en la fuente.',
            )}
          </p>
        </div>
        <p className="text-sm text-ink-muted">
          <span className="font-display text-2xl font-semibold tabular-nums text-ink">
            {readiness.dimensionsWithEvidence}
          </span>{' '}
          {t('de 5 con evidencia')}
        </p>
      </div>

      <ol className="mt-6 divide-y divide-line border-y border-line">
        {readiness.dimensions.map((d, i) => (
          <li key={d.id}>
            <a
              href={`#dim-${d.id}`}
              className="group grid grid-cols-[2rem_1fr] items-center gap-x-3 gap-y-2 py-4 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-fill/60 sm:grid-cols-[2rem_1fr_auto]"
            >
              <span className="font-mono text-xs text-ink-faint">0{i + 1}</span>
              <span className="min-w-0">
                <span className="block text-base font-medium text-ink group-hover:text-brand-text">
                  {t(d.title)}
                </span>
                <span className="block text-sm text-ink-muted">{t(d.question)}</span>
              </span>
              <span className="col-start-2 flex flex-col gap-1.5 sm:col-start-3 sm:items-end">
                <ProvenanceMeter level={d.strongest} />
                <LevelText level={d.strongest} />
              </span>
            </a>
          </li>
        ))}
      </ol>

      <div className="mt-6">
        <h3 className="text-xs font-semibold text-ink-muted">
          {t('Escala de respaldo, de menor a mayor')}
        </h3>
        <ol className="mt-3 flex flex-wrap gap-2">
          {PROVENANCE_ORDER.map((l, i) => (
            <li
              key={l}
              className="inline-flex items-center gap-2 rounded-full border border-line bg-surface-200 px-3 py-1 text-xs text-ink-muted"
            >
              <span className="font-mono text-ink-faint">{i + 1}</span>
              {t(PROVENANCE_LABEL[l])}
            </li>
          ))}
        </ol>
      </div>
    </Card>
  );
}

function DimensionCard({ d, index }: { d: DimensionReadiness; index: number }) {
  const t = useAppTranslation();
  return (
    <Card id={`dim-${d.id}`} className="scroll-mt-24 p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <span className="font-mono text-xs text-ink-faint">0{index + 1}</span>
          <h3 className="mt-1 text-lg font-medium text-ink">{t(d.title)}</h3>
        </div>
        <span className="flex flex-col items-end gap-1.5 pt-1">
          <ProvenanceMeter level={d.strongest} />
          <LevelText level={d.strongest} />
        </span>
      </div>
      <p className="mt-2 text-sm text-ink-muted">{t(d.question)}</p>

      <div className="mt-5">
        <h4 className="text-xs font-semibold text-ink-muted">{t('Lo que hay')}</h4>
        {d.items.length ? (
          <ul className="mt-2 space-y-2">
            {d.items.map((it) => (
              <li
                key={it.label}
                className="rounded-xl border border-line bg-surface-200 px-3 py-2.5"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <span className="text-sm font-medium text-ink">{t(it.label)}</span>
                  <span
                    className={`text-xs font-medium ${it.level ? 'text-brand-text' : 'text-ink-faint'}`}
                  >
                    {t(it.level ? PROVENANCE_LABEL[it.level] : 'No cuenta como evidencia')}
                  </span>
                </div>
                {it.note ? <p className="mt-0.5 text-xs text-ink-muted">{t(it.note)}</p> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 rounded-xl border border-dashed border-line px-3 py-3 text-sm text-ink-muted">
            {t(
              d.id === 'growth'
                ? 'Se evalúa a partir de las otras cuatro dimensiones y de lo que buscas financiar.'
                : 'Todavía no hay datos registrados en esta dimensión.',
            )}
          </p>
        )}
      </div>

      <div className="mt-5">
        <h4 className="text-xs font-semibold text-ink-muted">{t('Lo que falta')}</h4>
        <ul className="mt-2 space-y-1.5">
          {d.gaps.map((g) => (
            <li key={g} className="flex gap-2 text-sm text-ink">
              <span
                className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full border border-line-strong"
                aria-hidden
              />
              {t(g)}
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

export function DimensionDetails({ readiness }: { readiness: PassportReadiness }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {readiness.dimensions.map((d, i) => (
        <div key={d.id} className={i === readiness.dimensions.length - 1 ? 'md:col-span-2' : ''}>
          <DimensionCard d={d} index={i} />
        </div>
      ))}
    </div>
  );
}

export function Roadmap({ readiness }: { readiness: PassportReadiness }) {
  const t = useAppTranslation();
  return (
    <Card className="p-6 sm:p-8">
      <h2 className="text-xl font-semibold text-ink">{t('Hoja de ruta')}</h2>
      <p className="mt-1 max-w-xl text-sm text-ink-muted">
        {t(
          'Los siguientes pasos, empezando por las dimensiones con menos respaldo. Completarlos fortalece tu Pasaporte; no garantiza la aprobación de un financiamiento.',
        )}
      </p>
      <ol className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {readiness.roadmap.map((s, i) => (
          <li key={s.title} className="rounded-xl border border-line bg-surface-200 p-4">
            <span className="grid h-7 w-7 place-items-center rounded-full border border-line-strong font-mono text-xs text-ink">
              {i + 1}
            </span>
            <p className="mt-3 text-sm font-medium text-ink">{t(s.title)}</p>
            <p className="mt-1 text-xs text-ink-muted">{t(s.dimension)}</p>
          </li>
        ))}
      </ol>
    </Card>
  );
}
