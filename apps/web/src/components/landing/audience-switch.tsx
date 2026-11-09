'use client';

import { cn } from '@fondealo/ui';
import { useId, useRef, useState, type KeyboardEvent } from 'react';
import type { JourneyPath } from './content';
import { CheckIcon } from './icons';

/** Startups / Empresas / Inversionistas as a segmented control over one panel. Startups first. */
export function AudienceSwitch({ label, paths }: { label: string; paths: JourneyPath[] }) {
  const [active, setActive] = useState(0);
  const base = useId();
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const n = paths.length;
    const next = (active + (e.key === 'ArrowRight' ? 1 : n - 1)) % n;
    setActive(next);
    tabs.current[next]?.focus();
  };

  return (
    <div>
      <div
        role="tablist"
        aria-label={label}
        className="grid w-full grid-flow-col auto-cols-auto rounded-full sm:inline-grid sm:w-auto sm:auto-cols-fr bg-l-ocean p-1 ring-1 ring-inset ring-l-teal/50"
      >
        {paths.map((p, i) => (
          <button
            key={p.id}
            ref={(el) => {
              tabs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${base}-tab-${p.id}`}
            aria-selected={active === i}
            aria-controls={`${base}-panel-${p.id}`}
            tabIndex={active === i ? 0 : -1}
            onClick={() => setActive(i)}
            onKeyDown={onKey}
            className={cn(
              'h-11 whitespace-nowrap rounded-full px-3 text-sm font-semibold transition-colors duration-200 sm:px-7 sm:text-[15px]',
              active === i ? 'bg-l-ink text-l-midnight' : 'text-l-mist hover:text-l-ink',
            )}
          >
            {p.title}
          </button>
        ))}
      </div>

      {paths.map((p, i) => (
        <div
          key={p.id}
          role="tabpanel"
          id={`${base}-panel-${p.id}`}
          aria-labelledby={`${base}-tab-${p.id}`}
          hidden={active !== i}
          className="l-panel mt-8 gap-8 [&:not([hidden])]:grid rounded-[24px] bg-l-ocean/60 p-6 ring-1 ring-inset ring-l-teal/45 sm:p-10 lg:grid-cols-[4fr_8fr] lg:gap-14"
        >
          <div>
            <h3 className="font-sora text-2xl font-semibold tracking-[-0.02em] text-l-ink sm:text-3xl">
              {p.title}
            </h3>
            <p className="mt-2 text-base text-l-mist">{p.who}</p>
          </div>
          <ul className="grid gap-4 sm:grid-cols-3">
            {p.items.map((item) => (
              <li
                key={item}
                className="rounded-2xl bg-l-midnight/70 p-5 ring-1 ring-inset ring-line"
              >
                <span
                  aria-hidden
                  className="grid h-9 w-9 place-items-center rounded-full bg-l-electric/15 text-l-aqua"
                >
                  <CheckIcon size={16} />
                </span>
                <p className="mt-4 text-base leading-relaxed text-l-ink">{item}</p>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
