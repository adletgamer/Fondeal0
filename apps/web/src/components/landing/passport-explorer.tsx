'use client';

import { cn } from '@fondealo/ui';
import { useId, useRef, useState, type KeyboardEvent } from 'react';
import type { LandingContent, LayerId, SignalState } from './content';
import { LayerIcon } from './icons';
import { StatusChip } from './status-chip';

type Platform = LandingContent['platform'];

/**
 * The five passport dimensions as tabs; the illustrative passport beside them
 * lights up the rows of the chosen dimension. Every row stays in the page, so the
 * view reads fine without JavaScript.
 */
export function PassportExplorer({
  platform,
  layerNames,
  states,
}: {
  platform: Platform;
  layerNames: Record<LayerId, string>;
  states: Record<SignalState, { label: string }>;
}) {
  const [active, setActive] = useState<LayerId>('identity');
  const base = useId();
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const p = platform.preview;
  const ids = platform.layers.map((l) => l.id);

  const onKey = (e: KeyboardEvent, i: number) => {
    const step =
      e.key === 'ArrowDown' || e.key === 'ArrowRight'
        ? 1
        : e.key === 'ArrowUp' || e.key === 'ArrowLeft'
          ? -1
          : 0;
    if (!step) return;
    e.preventDefault();
    const next = (i + step + ids.length) % ids.length;
    setActive(ids[next]!);
    tabs.current[next]?.focus();
  };

  return (
    <div className="grid gap-10 lg:grid-cols-[5fr_7fr] lg:gap-14">
      <div
        role="tablist"
        aria-label={platform.tabsAria}
        aria-orientation="vertical"
        className="grid content-start gap-2"
      >
        {platform.layers.map((layer, i) => {
          const on = layer.id === active;
          return (
            <button
              key={layer.id}
              ref={(el) => {
                tabs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`${base}-tab-${layer.id}`}
              aria-selected={on}
              aria-controls={`${base}-panel`}
              tabIndex={on ? 0 : -1}
              onClick={() => setActive(layer.id)}
              onMouseEnter={() => setActive(layer.id)}
              onKeyDown={(e) => onKey(e, i)}
              className={cn(
                'group relative grid grid-cols-[2.75rem_1fr] items-start gap-4 rounded-2xl p-4 text-left transition-colors duration-200 sm:p-5',
                on ? 'bg-l-ocean ring-1 ring-inset ring-l-teal/70' : 'hover:bg-l-ocean/50',
              )}
            >
              <span
                aria-hidden
                className={cn(
                  'grid h-11 w-11 place-items-center rounded-xl ring-1 ring-inset transition-colors duration-200',
                  on
                    ? 'bg-l-electric text-l-midnight ring-l-electric'
                    : 'text-l-aqua ring-l-teal/60',
                )}
              >
                <LayerIcon id={layer.id} />
              </span>
              <span className="min-w-0">
                <span className="block font-sora text-lg font-semibold tracking-[-0.01em] text-l-ink">
                  {layerNames[layer.id]}
                </span>
                <span className="mt-0.5 block text-base text-l-mist">{layer.text}</span>
                <span
                  className={cn(
                    'grid transition-[grid-template-rows] duration-300 motion-reduce:transition-none',
                    on ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
                  )}
                >
                  <span className="overflow-hidden">
                    <span className="block pt-2 text-sm leading-relaxed text-l-ink/85">
                      {layer.examples}
                    </span>
                  </span>
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <figure
        id={`${base}-panel`}
        role="tabpanel"
        aria-label={p.aria}
        className="passport min-w-0 self-start p-5 sm:p-7"
      >
        <div className="flex items-start justify-between gap-4 border-b border-l-teal/40 pb-5">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-l-aqua">{p.title}</p>
            <p className="mt-1 font-sora text-xl font-semibold tracking-[-0.01em] text-l-ink sm:text-2xl">
              {p.company}
            </p>
            <p className="mt-1 text-sm text-l-mist">{p.companyId}</p>
          </div>
          <span
            aria-hidden
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-l-aqua ring-1 ring-inset ring-l-teal/60"
          >
            <LayerIcon id={active} />
          </span>
        </div>
        <ul className="mt-3 divide-y divide-l-teal/25">
          {p.rows.map((row) => {
            const on = row.layer === active;
            return (
              <li
                key={row.name}
                className={cn(
                  'flex items-center justify-between gap-4 rounded-xl px-3 py-3.5 transition-[opacity,background-color] duration-300 motion-reduce:transition-none',
                  on ? 'bg-l-electric/10 opacity-100' : 'opacity-45',
                )}
              >
                <span className="min-w-0">
                  <span className="block text-sm text-l-mist">{layerNames[row.layer]}</span>
                  <span className="block text-base font-medium text-l-ink">{row.name}</span>
                </span>
                <StatusChip state={row.state} label={states[row.state].label} />
              </li>
            );
          })}
        </ul>
        <figcaption className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-l-teal/40 pt-4 text-sm text-l-mist">
          <span>{p.footer}</span>
          <span className="rounded-full border border-dashed border-l-blue/60 px-3 py-1 font-semibold text-l-blue">
            {p.caption}
          </span>
        </figcaption>
      </figure>
    </div>
  );
}
