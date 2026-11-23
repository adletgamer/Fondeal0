'use client';

import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { cn } from '@fondealo/ui';
import { Icon3D } from '@/components/brand/icon-3d';
import { content, LEVELS, type LayerId, type Locale, type SignalState } from './content';

/**
 * Five bars, one per level of backing: as many fill as the level reached.
 * The level is always written next to it; the bars only reinforce it.
 */
function Meter({ state }: { state: SignalState }) {
  const filled = state === 'pending' ? 0 : LEVELS.indexOf(state) + 1;
  return (
    <span aria-hidden className="flex items-center gap-1">
      {LEVELS.map((l, i) => (
        <span
          key={l}
          className={cn(
            'h-1.5 w-4 rounded-full',
            i < filled ? 'bg-brand-fill' : 'bg-line-strong/40',
          )}
        />
      ))}
    </span>
  );
}

/**
 * SIGNAL: the passport as five dimensions, each fact with its level of
 * backing and what is still missing. A real fragment of the product
 * (`data-ui`), labelled as a sample. Without JavaScript it renders the first
 * dimension and stays readable.
 */
export function SignalLedger({ locale }: { locale: Locale }) {
  const t = content[locale].signals;
  const [layerId, setLayerId] = useState<LayerId>('identity');
  const layer = t.layers.find((l) => l.id === layerId) ?? t.layers[0]!;
  const groupId = useId();
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  function onKey(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    const delta =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? -1
          : 0;
    if (!delta) return;
    e.preventDefault();
    const next = (index + delta + t.layers.length) % t.layers.length;
    setLayerId(t.layers[next]!.id);
    tabs.current[next]?.focus();
  }

  return (
    <div className="relative w-full min-w-0 max-w-[540px] pt-10">
      {/* Pages behind the cover: depth from tone, not shadow. */}
      <div
        aria-hidden
        className="absolute inset-x-8 bottom-[-14px] top-16 rounded-3xl bg-surface-0/70"
      />
      <div
        aria-hidden
        className="absolute inset-x-14 bottom-[-26px] top-20 rounded-3xl bg-surface-0/40"
      />

      <figure
        data-ui
        aria-label={t.passportTitle}
        className="relative rounded-3xl bg-surface-200 text-ink"
      >
        <Icon3D
          key={`icon-${layer.id}`}
          name={layer.icon}
          size={120}
          className="pointer-events-none absolute -top-14 right-3 z-20 animate-fade-up motion-reduce:animate-none"
        />

        <div className="px-6 pb-2 pt-6">
          <p className="text-[13px] font-medium text-ink-muted">{t.passportTitle}</p>
          <p className="mt-0.5 text-lg font-semibold">{t.company}</p>
          <span className="mt-2 inline-block rounded-md border border-line-strong px-2 py-0.5 text-[13px] font-medium text-ink-muted">
            {t.sample}
          </span>
        </div>

        <div
          role="radiogroup"
          aria-label={t.layersAria}
          id={groupId}
          className="mx-4 mt-3 flex flex-wrap gap-1 rounded-xl bg-surface-0/50 p-1"
        >
          {t.layers.map((l, i) => {
            const selected = l.id === layerId;
            return (
              <button
                key={l.id}
                ref={(el) => {
                  tabs.current[i] = el;
                }}
                type="button"
                role="radio"
                aria-checked={selected}
                tabIndex={selected ? 0 : -1}
                onClick={() => setLayerId(l.id)}
                onKeyDown={(e) => onKey(e, i)}
                className={cn(
                  'min-h-11 flex-auto rounded-lg px-3 text-center text-[13px] font-medium leading-tight transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring motion-reduce:transition-none sm:text-sm',
                  selected ? 'bg-surface-100 text-ink' : 'text-ink-muted hover:text-ink',
                )}
              >
                {l.label}
              </button>
            );
          })}
        </div>

        <ol key={`list-${layer.id}`} className="px-6 pb-3 pt-5" aria-live="polite">
          {layer.items.map((s, i) => (
            <li
              key={s.name}
              style={{ animationDelay: `${i * 60}ms` }}
              className="flex animate-fade-up items-center justify-between gap-4 border-b border-line py-3 last:border-b-0 motion-reduce:animate-none"
            >
              <span className="min-w-0">
                <span className="block text-[15px] font-medium leading-snug">{s.name}</span>
                <span className="mt-1.5 block">
                  <Meter state={s.state} />
                </span>
              </span>
              <span
                className={cn(
                  'shrink-0 text-right text-[13px] font-medium',
                  s.state === 'pending' ? 'text-ink-muted' : 'text-brand-text',
                )}
              >
                {t.states[s.state]}
              </span>
            </li>
          ))}
        </ol>

        <figcaption className="flex items-baseline justify-between gap-4 rounded-b-3xl bg-surface-0/40 px-6 py-3.5 text-[13px] text-ink-muted">
          <span className="font-medium text-ink">{t.missing(layer.gap)}</span>
          <span className="shrink-0">{t.sample}</span>
        </figcaption>
      </figure>
    </div>
  );
}

/** Legend: the five levels of backing, weakest first, plus "pending". */
export function SignalRules({ locale }: { locale: Locale }) {
  const t = content[locale].signals;
  return (
    <div className="mt-8">
      <p className="text-sm font-semibold text-ink-muted">{t.scaleTitle}</p>
      <ol className="mt-3 space-y-2.5">
        {LEVELS.map((l) => (
          <li key={l} className="flex items-center gap-3 text-base text-ink-muted">
            <Meter state={l} />
            <span>{t.scale[l]}</span>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-sm text-ink-muted">{t.pendingRule}</p>
    </div>
  );
}
