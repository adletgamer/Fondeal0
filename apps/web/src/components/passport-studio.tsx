'use client';

import { useActionState, useEffect, useState } from 'react';
import { Button } from '@fondealo/ui';
import type { Passport } from '@fondealo/types';
import type { DataSource } from '@/lib/data/opportunities';
import { savePassportTheme, type ThemeResult } from '@/lib/actions/passport-theme';
import {
  DEFAULT_PASSPORT_THEME,
  PASSPORT_PATTERNS,
  PASSPORT_PRESETS,
  isHexColor,
  swatchGradient,
  type PassportPattern,
  type PassportPresetId,
  type PassportTheme,
} from '@/lib/passport-theme';
import { PassportV2 } from './passport-v2';
import { Lock } from './icons';

const PATTERN_LABEL: Record<PassportPattern, string> = {
  lines: 'Líneas',
  dots: 'Puntos',
  none: 'Liso',
};

const initialState: ThemeResult | null = null;

/**
 * Passport + a live customizer, folded under the card. The owner restyles the
 * *identity layer* only — colours and pattern — and sees the change instantly.
 * What the data layer says (score, KYB, repayments) is not editable here or anywhere.
 */
export function PassportStudio({
  passport,
  source,
  holder,
  explorerUrl,
  initialTheme,
}: {
  passport: Passport;
  source: Exclude<DataSource, 'unavailable'>;
  holder?: { name: string; place: string };
  explorerUrl?: string;
  initialTheme: PassportTheme;
}) {
  const [state, formAction, pending] = useActionState(savePassportTheme, initialState);
  const [theme, setTheme] = useState<PassportTheme>(initialTheme);
  const [saved, setSaved] = useState<PassportTheme>(initialTheme);

  useEffect(() => {
    if (state?.ok) setSaved(state.theme);
  }, [state]);

  const dirty =
    theme.preset !== saved.preset ||
    theme.pattern !== saved.pattern ||
    (theme.preset === 'custom' && theme.accent !== saved.accent);
  const customInvalid = theme.preset === 'custom' && !isHexColor(theme.accent);

  function pickPreset(id: PassportPresetId) {
    setTheme((t) => ({
      ...t,
      preset: id,
      // Seed the custom colour so the swatch shows something sensible immediately.
      accent: id === 'custom' ? (t.accent ?? '#22d3ee') : null,
    }));
  }

  const focusRing =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-fill/60';

  return (
    <div className="mx-auto w-full max-w-[380px] space-y-4 lg:mx-0">
      <PassportV2
        passport={passport}
        source={source}
        holder={holder}
        explorerUrl={explorerUrl}
        theme={customInvalid ? saved : theme}
      />

      <details className="group rounded-2xl border border-line bg-surface-100">
        <summary
          className={`flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-3 text-sm font-medium text-ink [&::-webkit-details-marker]:hidden ${focusRing}`}
        >
          Personalizar apariencia
          <span
            className="text-ink-faint transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-open:rotate-45 motion-reduce:transition-none"
            aria-hidden
          >
            +
          </span>
        </summary>

        <div className="border-t border-line px-4 pb-4 pt-4">
          <p className="text-sm text-ink-muted">
            Cambia solo los colores y el patrón de la parte superior. La vista previa es inmediata.
          </p>

          <form action={formAction} className="mt-4 space-y-5">
            <input type="hidden" name="preset" value={theme.preset} />
            <input type="hidden" name="accent" value={theme.accent ?? ''} />
            <input type="hidden" name="pattern" value={theme.pattern} />

            <fieldset>
              <legend className="text-xs font-medium text-ink-muted">Tema de color</legend>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {[
                  ...PASSPORT_PRESETS.map((p) => ({
                    id: p.id as PassportPresetId,
                    label: p.label,
                  })),
                  { id: 'custom' as PassportPresetId, label: 'Propio' },
                ].map((p) => {
                  const selected = theme.preset === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => pickPreset(p.id)}
                      className={[
                        'flex min-h-11 flex-col items-center gap-1.5 rounded-xl border p-2 text-center transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]',
                        focusRing,
                        selected
                          ? 'border-ink bg-surface-200'
                          : 'border-line hover:border-line-strong',
                      ].join(' ')}
                    >
                      <span
                        className="h-8 w-8 rounded-full"
                        style={{ background: swatchGradient(p.id, theme.accent) }}
                      />
                      <span className="text-xs font-medium text-ink">{p.label}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {theme.preset === 'custom' ? (
              <div className="flex items-center gap-3 rounded-xl border border-line bg-surface-200 p-3">
                <input
                  type="color"
                  aria-label="Elegir un color de acento propio"
                  value={isHexColor(theme.accent) ? theme.accent : '#22d3ee'}
                  onChange={(e) =>
                    setTheme((t) => ({ ...t, accent: e.target.value.toLowerCase() }))
                  }
                  className="h-10 w-12 cursor-pointer rounded-lg border border-line bg-surface-100 p-1"
                />
                <div className="flex-1">
                  <label className="text-xs font-medium text-ink-muted" htmlFor="accent-hex">
                    Color de acento
                  </label>
                  <input
                    id="accent-hex"
                    value={theme.accent ?? ''}
                    onChange={(e) => {
                      const v = e.target.value.trim();
                      setTheme((t) => ({ ...t, accent: v.startsWith('#') ? v : `#${v}` }));
                    }}
                    maxLength={7}
                    placeholder="#22d3ee"
                    aria-invalid={customInvalid || undefined}
                    className="mt-1 w-full rounded-lg border border-line bg-surface-100 px-3 py-1.5 font-mono text-sm text-ink focus:border-brand-line focus:outline-none focus:ring-2 focus:ring-brand-fill/30"
                  />
                </div>
              </div>
            ) : null}

            <fieldset>
              <legend className="text-xs font-medium text-ink-muted">Patrón</legend>
              <div className="mt-2 inline-flex rounded-xl border border-line bg-surface-200 p-1">
                {PASSPORT_PATTERNS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={theme.pattern === p}
                    onClick={() => setTheme((t) => ({ ...t, pattern: p }))}
                    className={[
                      'rounded-lg px-4 py-1.5 text-sm font-medium transition-colors duration-300',
                      focusRing,
                      theme.pattern === p
                        ? 'bg-surface-100 text-ink'
                        : 'text-ink-muted hover:text-ink',
                    ].join(' ')}
                  >
                    {PATTERN_LABEL[p]}
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={pending || !dirty || customInvalid}>
                {pending ? 'Guardando…' : 'Guardar apariencia'}
              </Button>
              <button
                type="button"
                onClick={() => setTheme(DEFAULT_PASSPORT_THEME)}
                className={`rounded text-sm font-medium text-ink-muted underline-offset-2 hover:text-ink hover:underline ${focusRing}`}
              >
                Restablecer
              </button>
            </div>
            <div aria-live="polite" className="text-xs">
              {customInvalid ? (
                <p className="text-danger-text">Ingresa un color válido, como #22d3ee.</p>
              ) : null}
              {state && !state.ok ? <p className="text-danger-text">{state.error}</p> : null}
              {state && state.ok && !dirty ? (
                <p className="text-brand-text">{state.message}</p>
              ) : null}
            </div>
          </form>

          <div className="mt-5 flex items-start gap-3 rounded-xl border border-line bg-surface-200 p-3">
            <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-ink text-surface-0">
              <Lock width={14} height={14} />
            </span>
            <p className="text-xs text-ink-muted">
              <strong className="font-semibold text-ink">El estilo no cambia los datos.</strong> Los
              colores no modifican el estado KYB, el puntaje ni el historial. La tarjeta indica de
              dónde vienen sus datos; un registro en Testnet por sí solo no prueba una revisión KYB
              independiente.
            </p>
          </div>
        </div>
      </details>
    </div>
  );
}
