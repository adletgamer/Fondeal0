/**
 * The landing's type scale (ratio ~1.25). Sora for display, Onest for UI and
 * body (docs/design/landing-redesign-2026-11/plan.md). Every visible size on
 * the page maps to one of these; status chips use their own 13px.
 */
export const type = {
  display:
    'font-sora text-[clamp(2.5rem,6.4vw,4.25rem)] font-semibold leading-[1.03] tracking-[-0.035em]',
  h2: 'font-sora text-[clamp(1.875rem,3.4vw,2.75rem)] font-semibold leading-[1.08] tracking-[-0.025em]',
  h3: 'font-sora text-lg font-semibold leading-snug tracking-[-0.01em] sm:text-xl',
  lead: 'text-lg leading-relaxed sm:text-xl sm:leading-relaxed',
  body: 'text-base leading-relaxed',
  meta: 'text-sm leading-normal',
} as const;

/** One pair of page margins for every section (16px gutter on phones). */
export const frame = 'mx-auto w-full max-w-[1200px] px-4 sm:px-8';

/** Vertical rhythm shared by the content sections. */
export const band = 'py-20 sm:py-28';
