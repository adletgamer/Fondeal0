import type { CSSProperties } from 'react';
import { cn } from '@fondealo/ui';
import { content, type Locale, type SignalState } from './content';
import { LayerIcon } from './icons';
import { StatusChip } from './status-chip';

const stagger = (i: number) => ({ '--i': i }) as CSSProperties;

const SEGMENT: Record<SignalState, string> = {
  verified: 'bg-l-electric',
  declared: 'bg-l-blue/70',
  pending: 'border border-dashed border-l-mist/60',
};

/**
 * The hero object: an illustrative Business Passport for "your company".
 * Server-rendered HTML and CSS only. On load its rows arrive in order and two
 * states resolve (pending → verified, declared → verified) once, in under
 * three seconds; with reduced motion it renders in its final state.
 */
export function PassportPreview({ locale, className }: { locale: Locale; className?: string }) {
  const t = content[locale];
  const p = t.hero.preview;
  return (
    <figure className={cn('relative', className)} aria-label={p.aria}>
      {/* The orbit from the mark, once, as a hairline behind the object. */}
      <svg
        aria-hidden
        viewBox="0 0 600 400"
        className="pointer-events-none absolute left-1/2 top-1/2 -z-0 w-[135%] max-w-none -translate-x-1/2 -translate-y-1/2 text-l-teal"
        fill="none"
      >
        <ellipse
          cx="300"
          cy="210"
          rx="285"
          ry="110"
          transform="rotate(-12 300 210)"
          stroke="currentColor"
          strokeWidth="1.2"
          pathLength={1200}
          className="l-orbit"
          style={{ '--len': 1200 } as CSSProperties}
        />
        <circle cx="579" cy="151" r="6" className="l-rise fill-l-electric" style={stagger(8)} />
      </svg>

      <div className="passport relative z-10 mx-auto w-full max-w-[440px] p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-medium text-l-aqua">{p.title}</p>
            <p className="mt-1 truncate font-sora text-xl font-semibold tracking-[-0.01em] text-l-ink">
              {p.company}
            </p>
            <p className="mt-0.5 text-sm text-l-mist">{p.companyId}</p>
          </div>
          <span
            aria-hidden
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-l-midnight/60 text-l-aqua ring-1 ring-inset ring-l-teal/60"
          >
            <LayerIcon id="identity" size={22} />
          </span>
        </div>

        <div aria-hidden className="mt-5 flex gap-1.5">
          {p.rows.map((r, i) => (
            <span
              key={r.name}
              className={cn('l-row h-1.5 flex-1 rounded-full', SEGMENT[r.state])}
              style={stagger(i)}
            />
          ))}
        </div>

        <ul className="mt-4 divide-y divide-l-teal/30">
          {p.rows.map((r, i) => (
            <li
              key={r.name}
              className="l-row flex items-center justify-between gap-3 py-3"
              style={stagger(i)}
            >
              <span className="flex min-w-0 items-center gap-3">
                <LayerIcon id={r.layer} size={18} className="shrink-0 text-l-mist" />
                <span className="min-w-0">
                  <span className="block text-[13px] leading-tight text-l-mist">
                    {t.layerNames[r.layer]}
                  </span>
                  <span className="block text-[15px] font-medium leading-snug text-l-ink">
                    {r.name}
                  </span>
                </span>
              </span>
              {r.from ? (
                <span className="l-swap shrink-0 justify-items-end">
                  <span aria-hidden className="l-swap-from" style={stagger(i + 4)}>
                    <StatusChip state={r.from} label={t.states[r.from].label} />
                  </span>
                  <span className="l-swap-to" style={stagger(i + 4)}>
                    <StatusChip state={r.state} label={t.states[r.state].label} />
                  </span>
                </span>
              ) : (
                <StatusChip state={r.state} label={t.states[r.state].label} className="shrink-0" />
              )}
            </li>
          ))}
        </ul>

        <p className="mt-2 text-[13px] text-l-mist">{p.footer}</p>
      </div>

      <figcaption className="relative z-10 mt-4 text-center text-[13px] text-l-mist">
        {p.caption}
      </figcaption>
    </figure>
  );
}
