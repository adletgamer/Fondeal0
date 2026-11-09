'use client';

import { cn } from '@fondealo/ui';
import { useId, useState, type CSSProperties } from 'react';
import type { LandingContent } from './content';
import { TrustIcon } from './icons';

type Principle = LandingContent['trust']['principles'][number];

/**
 * Principles as panels that widen when pointed at or focused (from `lg`); one
 * is always open. Each carries its own halftone render (public/landing, made
 * by docs/design/landing-redesign-2026-11/art/trust_art.py). On smaller
 * screens every panel shows its text.
 */
export function TrustPanels({ items }: { items: Principle[] }) {
  const [active, setActive] = useState(0);
  const base = useId();

  return (
    <ul className="grid gap-3 lg:flex lg:h-[420px] lg:gap-3">
      {items.map((p, i) => {
        const on = active === i;
        return (
          <li
            key={p.id}
            onMouseEnter={() => setActive(i)}
            data-on={on || undefined}
            className={cn(
              'l-trust relative flex min-h-[280px] min-w-0 flex-col overflow-hidden rounded-[24px] p-6 ring-1 ring-inset sm:p-7',
              'lg:transition-[flex-grow,background-color] lg:duration-500 lg:ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none',
              on
                ? 'bg-l-ink text-l-midnight ring-l-ink lg:flex-[3]'
                : 'bg-l-ocean/70 text-l-ink ring-l-teal/45 lg:flex-1',
            )}
          >
            {/* Halftone render of the principle, coloured by CSS (globals.css). */}
            <span
              aria-hidden
              className="l-trust-art"
              style={{ '--art': `url(/landing/trust-${p.id}.webp)` } as CSSProperties}
            />
            <span
              aria-hidden
              className="relative grid h-12 w-12 place-items-center rounded-2xl bg-l-midnight text-l-aqua"
            >
              <TrustIcon id={p.id} />
            </span>
            <div className="relative mt-auto pt-8">
              <h3>
                <button
                  type="button"
                  aria-expanded={on}
                  aria-controls={`${base}-${p.id}`}
                  onClick={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  className="text-left font-sora text-xl font-semibold leading-snug tracking-[-0.015em] after:absolute after:inset-0 after:content-['']"
                >
                  {p.title}
                </button>
              </h3>
              <p
                id={`${base}-${p.id}`}
                className={cn(
                  'mt-3 max-w-[36ch] text-base leading-relaxed transition-opacity duration-300 motion-reduce:transition-none',
                  on ? 'text-l-midnight/80 lg:opacity-100' : 'text-l-mist lg:hidden',
                )}
              >
                {p.text}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
