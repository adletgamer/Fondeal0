import type { CSSProperties } from 'react';
import Link from 'next/link';
import { buttonVariants, cn } from '@fondealo/ui';
import { FondealoLogo, FondealoMark } from '@/components/brand/mark';
import { content, type LandingContent, type LayerId, type Locale } from './content';
import { ArrowIcon, CheckIcon, CrossIcon, LayerIcon, LockIcon, PlusIcon } from './icons';
import { MobileNav } from './mobile-nav';
import { PassportPreview } from './passport-preview';
import { StatusChip } from './status-chip';
import { band, frame, type } from './type';
import { WaitlistForm } from './waitlist-form';

/** Stagger index for entrances (see globals.css). */
const stagger = (i: number) => ({ '--i': i }) as CSSProperties;

/**
 * `base` prefixes in-page anchors so the header and footer also work from the
 * legal pages: '' on the landing itself, '/' or '/en' elsewhere.
 */
const at = (base: string, href: string) => (href.startsWith('#') ? `${base}${href}` : href);

const LAYERS: LayerId[] = ['identity', 'activity', 'evidence', 'finance'];

export function LandingHeader({ locale, base = '' }: { locale: Locale; base?: string }) {
  const t = content[locale];
  const home = locale === 'en' ? '/en' : '/';
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-l-midnight/95 backdrop-blur-sm">
      <div className={cn(frame, 'flex h-16 items-center justify-between gap-3 sm:h-[72px]')}>
        <Link href={home} aria-label={t.header.home} className="landing-logo rounded-lg text-l-ink">
          <FondealoLogo size={30} />
        </Link>
        <nav aria-label={t.header.navAria} className="hidden items-center gap-0.5 xl:flex">
          {t.nav.map((n) => (
            <a
              key={n.href}
              href={at(base, n.href)}
              className="whitespace-nowrap rounded-lg px-3 py-2 text-[15px] font-medium text-l-mist transition-colors duration-150 hover:bg-l-ocean hover:text-l-ink"
            >
              {n.label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-1 sm:gap-2">
          <a
            href={t.header.switchHref}
            hrefLang={t.header.switchLang}
            lang={t.header.switchLang}
            aria-label={t.header.switchAria}
            className="hidden h-11 min-w-11 items-center justify-center rounded-lg px-2 text-sm font-semibold text-l-mist transition-colors hover:bg-l-ocean hover:text-l-ink sm:inline-flex"
          >
            {t.header.switchLabel}
          </a>
          <Link
            href="/onboarding"
            className="hidden h-11 items-center whitespace-nowrap rounded-lg px-3 text-[15px] font-medium text-l-ink transition-colors hover:bg-l-ocean md:inline-flex"
          >
            {t.header.signIn}
          </Link>
          <a
            href={at(base, '#lista')}
            className={cn(buttonVariants({ size: 'md' }), 'px-4 sm:px-5')}
          >
            {t.header.request}
          </a>
          <MobileNav
            nav={t.nav.map((n) => ({ ...n, href: at(base, n.href) }))}
            navAria={t.header.navAria}
            open={t.header.menu}
            close={t.header.menuClose}
            signIn={t.header.signIn}
            lang={{
              href: t.header.switchHref,
              label: t.header.switchLabel,
              code: t.header.switchLang,
              aria: t.header.switchAria,
            }}
          />
        </div>
      </div>
    </header>
  );
}

export function Hero({ locale }: { locale: Locale }) {
  const t = content[locale].hero;
  return (
    <section aria-labelledby="hero-title" className="landing-hero-glow relative overflow-hidden">
      <div
        className={cn(
          frame,
          'grid items-center gap-14 pb-20 pt-12 sm:pt-16 lg:min-h-[calc(100svh-72px)] lg:grid-cols-[1.08fr_0.92fr] lg:gap-10 lg:pb-24 lg:pt-12',
        )}
      >
        <div className="min-w-0">
          <h1 id="hero-title" className={cn(type.display, 'text-balance text-l-ink')}>
            {t.lines.map((line, i) => (
              <span key={line} className="block overflow-hidden pb-[0.08em]">
                <span className="l-line" style={stagger(i)}>
                  {line}
                </span>
              </span>
            ))}
          </h1>
          <p
            className={cn(type.lead, 'l-rise mt-6 max-w-[36rem] text-pretty text-l-mist')}
            style={stagger(0)}
          >
            {t.lead}
          </p>
          <div className="l-rise mt-9 flex flex-wrap items-center gap-3" style={stagger(1)}>
            <a href="#lista" className={cn(buttonVariants({ size: 'xl' }), 'group px-7')}>
              {t.cta}
              <ArrowIcon className="transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none" />
            </a>
            <a
              href="#plataforma"
              className={cn(
                buttonVariants({ variant: 'outline', size: 'xl' }),
                'border-l-teal px-7 text-l-ink hover:border-l-blue hover:bg-l-ocean',
              )}
            >
              {t.secondary}
            </a>
          </div>
          <p className={cn(type.meta, 'l-rise mt-5 text-l-mist')} style={stagger(2)}>
            {t.note}
          </p>
        </div>

        <PassportPreview locale={locale} className="l-rise min-w-0" />
      </div>
    </section>
  );
}

export function Platform({ locale }: { locale: Locale }) {
  const t = content[locale];
  const p = t.platform;
  return (
    <section
      id="plataforma"
      aria-labelledby="platform-title"
      className="border-t border-line bg-l-midnight"
    >
      <div className={cn(frame, band, 'grid gap-14 lg:grid-cols-[5fr_7fr] lg:gap-20')}>
        <div className="min-w-0">
          <h2 id="platform-title" data-reveal className={cn(type.h2, 'text-balance text-l-ink')}>
            {p.heading}
          </h2>
          <p data-reveal className={cn(type.lead, 'mt-5 text-l-mist')}>
            {p.lead}
          </p>
          <div data-reveal className="mt-10">
            <h3 className="text-sm font-semibold text-l-ink">{p.statesTitle}</h3>
            <dl className="mt-4 space-y-4">
              {(['declared', 'pending', 'verified'] as const).map((s) => (
                <div key={s} className="grid gap-2 sm:grid-cols-[8.5rem_1fr] sm:items-baseline">
                  <dt>
                    <StatusChip state={s} label={t.states[s].label} />
                  </dt>
                  <dd className={cn(type.body, 'text-l-mist')}>{t.states[s].text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        <div
          data-reveal
          className="grid self-start overflow-hidden rounded-[20px] bg-l-ocean/60 ring-1 ring-inset ring-l-teal/45 sm:grid-cols-2"
        >
          {p.layers.map((layer, i) => (
            <div
              key={layer.id}
              className={cn(
                'p-6 sm:p-8',
                i > 0 && 'border-t border-l-teal/35',
                i === 1 && 'sm:border-l sm:border-t-0',
                i === 3 && 'sm:border-l',
              )}
            >
              <span
                aria-hidden
                className="grid h-11 w-11 place-items-center rounded-xl bg-l-midnight/70 text-l-aqua ring-1 ring-inset ring-l-teal/60"
              >
                <LayerIcon id={layer.id} />
              </span>
              <h3 className={cn(type.h3, 'mt-5 text-l-ink')}>{t.layerNames[layer.id]}</h3>
              <p className={cn(type.body, 'mt-2 font-medium text-l-ink')}>{layer.text}</p>
              <p className={cn(type.body, 'mt-1 text-l-mist')}>{layer.examples}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

type Path = LandingContent['journeys']['paths'][number];

function JourneyPath({ path }: { path: Path }) {
  return (
    <div className="h-full rounded-[20px] bg-l-midnight p-6 ring-1 ring-inset ring-line sm:p-8">
      <h3 className={cn(type.h3, 'text-l-ink')}>{path.title}</h3>
      <p className={cn(type.body, 'mt-1 text-l-mist')}>{path.who}</p>
      <ul className="mt-6 space-y-3">
        {path.items.map((item) => (
          <li key={item} className={cn(type.body, 'flex items-start gap-3 text-l-ink')}>
            <CheckIcon className="mt-1 shrink-0 text-l-aqua" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Journeys({ locale }: { locale: Locale }) {
  const t = content[locale].journeys;
  const [left, right] = t.paths;
  return (
    <section id="soluciones" aria-labelledby="journeys-title" className="bg-surface-100">
      <div className={cn(frame, band)}>
        <div className="max-w-2xl">
          <h2 id="journeys-title" data-reveal className={cn(type.h2, 'text-balance text-l-ink')}>
            {t.heading}
          </h2>
          <p data-reveal className={cn(type.lead, 'mt-5 text-l-mist')}>
            {t.lead}
          </p>
        </div>
        <div
          data-reveal
          className="relative mt-14 grid gap-5 lg:grid-cols-[1fr_13rem_1fr] lg:items-center lg:gap-0"
        >
          {/* The shared spine: both paths run through one passport. */}
          <svg
            aria-hidden
            className="pointer-events-none absolute inset-0 hidden h-full w-full text-l-teal lg:block"
            preserveAspectRatio="none"
            viewBox="0 0 100 10"
            fill="none"
          >
            <line
              x1="0"
              y1="5"
              x2="100"
              y2="5"
              stroke="currentColor"
              strokeWidth="1.5"
              vectorEffect="non-scaling-stroke"
              pathLength={400}
              className="l-spine"
            />
          </svg>
          <div className="relative lg:order-1">
            <JourneyPath path={left} />
          </div>
          <div className="relative order-first flex justify-start lg:order-2 lg:justify-center">
            <span className="inline-flex items-center gap-2.5 rounded-2xl bg-l-ocean px-4 py-3 ring-1 ring-inset ring-l-electric/60">
              <span className="landing-logo" aria-hidden>
                <FondealoMark size={22} />
              </span>
              <span className="text-sm font-semibold text-l-ink">{t.shared}</span>
            </span>
          </div>
          <div className="relative lg:order-3">
            <JourneyPath path={right} />
          </div>
        </div>
      </div>
    </section>
  );
}

export function Steps({ locale }: { locale: Locale }) {
  const t = content[locale].steps;
  return (
    <section id="como-funciona" aria-labelledby="steps-title" className="bg-l-midnight">
      <div className={cn(frame, band)}>
        <div className="max-w-2xl">
          <h2 id="steps-title" data-reveal className={cn(type.h2, 'text-l-ink')}>
            {t.heading}
          </h2>
          <p data-reveal className={cn(type.lead, 'mt-5 text-l-mist')}>
            {t.lead}
          </p>
        </div>
        <ol className="mt-14 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {t.items.map((step, i) => (
            <li
              key={step.title}
              data-reveal
              style={stagger(i)}
              className={cn('border-t-2 pt-6', step.live ? 'border-l-electric' : 'border-l-slate')}
            >
              <span
                aria-hidden
                className={cn(
                  'font-sora text-3xl font-semibold',
                  step.live ? 'text-l-aqua' : 'text-l-mist',
                )}
              >
                {i + 1}
              </span>
              <h3 className={cn(type.h3, 'mt-3 text-l-ink')}>{step.title}</h3>
              <p className={cn(type.body, 'mt-2 text-l-mist')}>{step.text}</p>
              <p
                className={cn(
                  'mt-4 inline-flex items-center gap-2 text-[13px] font-semibold',
                  step.live ? 'text-l-aqua' : 'text-l-mist',
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    'h-2 w-2 rounded-full',
                    step.live ? 'bg-l-electric' : 'border border-l-mist',
                  )}
                />
                {step.status}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function Trust({ locale }: { locale: Locale }) {
  const t = content[locale];
  const tr = t.trust;
  return (
    <section id="confianza" aria-labelledby="trust-title" className="bg-surface-100">
      <div className={cn(frame, band, 'grid gap-14 lg:grid-cols-[5fr_7fr] lg:gap-20')}>
        <div className="min-w-0">
          <h2 id="trust-title" data-reveal className={cn(type.h2, 'text-balance text-l-ink')}>
            {tr.heading}
          </h2>
          <p data-reveal className={cn(type.lead, 'mt-5 text-l-mist')}>
            {tr.lead}
          </p>
          <dl data-reveal className="mt-10 space-y-6">
            {tr.principles.map((pr) => (
              <div key={pr.title} className="border-l-2 border-l-teal pl-4">
                <dt className={cn(type.body, 'font-semibold text-l-ink')}>{pr.title}</dt>
                <dd className={cn(type.body, 'mt-1 text-l-mist')}>{pr.text}</dd>
              </div>
            ))}
          </dl>
          <p
            data-reveal
            className="mt-8 inline-flex items-center gap-2 rounded-full bg-l-ocean px-3.5 py-1.5 text-sm font-medium text-l-ink ring-1 ring-inset ring-l-teal/50"
          >
            <span aria-hidden className="h-2 w-2 rounded-full bg-l-blue" />
            {tr.stellar}
          </p>
        </div>

        <div data-reveal className="min-w-0 self-start">
          <div className="rounded-[20px] bg-l-midnight p-5 ring-1 ring-inset ring-l-teal/45 sm:p-7">
            <p className="inline-flex items-center gap-2 rounded-full border border-dashed border-l-blue/60 px-3 py-1 text-[13px] font-semibold text-l-blue">
              {tr.conceptLabel}
            </p>
            <p className="sr-only">{tr.tableCaption}</p>
            <ul className="mt-5 divide-y divide-l-teal/30">
              {tr.recipients.map((r) => (
                <li key={r.kind} className="py-5 first:pt-1 last:pb-1">
                  <p className={cn(type.body, 'font-semibold text-l-ink')}>{r.kind}</p>
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {LAYERS.map((id) => {
                      const sees = r.layers.includes(id);
                      return (
                        <li
                          key={id}
                          className={cn(
                            'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium',
                            sees
                              ? 'bg-l-ocean text-l-ink ring-1 ring-inset ring-l-teal/60'
                              : 'text-l-mist line-through decoration-l-mist/60',
                          )}
                        >
                          {sees ? (
                            <LayerIcon id={id} size={15} className="text-l-aqua" />
                          ) : (
                            <LockIcon />
                          )}
                          <span className="sr-only">{sees ? tr.sees : tr.hidden}: </span>
                          {t.layerNames[id]}
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ))}
            </ul>
          </div>
          <p className={cn(type.meta, 'mt-4 text-l-mist')}>{tr.conceptNote}</p>
        </div>
      </div>
    </section>
  );
}

export function Capital({ locale }: { locale: Locale }) {
  const t = content[locale].capital;
  return (
    <section id="capital" aria-labelledby="capital-title" className="bg-l-midnight">
      <div className={cn(frame, band)}>
        <div className="overflow-hidden rounded-[28px] bg-l-ocean ring-1 ring-inset ring-l-teal/50">
          <div className="p-6 sm:p-10 lg:p-14">
            <h2
              id="capital-title"
              data-reveal
              className={cn(type.h2, 'max-w-3xl text-balance text-l-ink')}
            >
              {t.heading}
            </h2>
            <p data-reveal className={cn(type.lead, 'mt-5 max-w-3xl text-l-mist')}>
              {t.lead}
            </p>
          </div>
          <div className="grid border-t border-l-teal/45 lg:grid-cols-2">
            <div data-reveal className="p-6 sm:p-10 lg:p-14">
              <h3 className={cn(type.h3, 'text-l-ink')}>{t.doTitle}</h3>
              <ul className="mt-6 space-y-4">
                {t.doItems.map((item) => (
                  <li key={item} className={cn(type.body, 'flex items-start gap-3 text-l-ink')}>
                    <CheckIcon className="mt-1 shrink-0 text-l-aqua" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div
              data-reveal
              style={stagger(1)}
              className="border-t border-l-teal/45 bg-l-midnight/55 p-6 sm:p-10 lg:border-l lg:border-t-0 lg:p-14"
            >
              <h3 className={cn(type.h3, 'text-l-ink')}>{t.notTitle}</h3>
              <ul className="mt-6 space-y-4">
                {t.notItems.map((item) => (
                  <li key={item} className={cn(type.body, 'flex items-start gap-3 text-l-ink')}>
                    <CrossIcon className="mt-1 shrink-0 text-l-mist" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
        <p className={cn(type.meta, 'mt-5 max-w-3xl text-l-mist')}>{t.note}</p>
      </div>
    </section>
  );
}

export function Faq({ locale }: { locale: Locale }) {
  const t = content[locale].faq;
  return (
    <section id="faq" aria-labelledby="faq-title" className="border-t border-line bg-l-midnight">
      <div className={cn(frame, band, 'grid gap-10 lg:grid-cols-[4fr_8fr] lg:gap-16')}>
        <div className="lg:sticky lg:top-28 lg:self-start">
          <h2 id="faq-title" className={cn(type.h2, 'text-balance text-l-ink')}>
            {t.heading}
          </h2>
          <p className={cn(type.body, 'mt-4 max-w-xs text-l-mist')}>
            {t.lead}{' '}
            <a
              href="#lista"
              className="font-medium text-l-aqua underline decoration-l-aqua/40 underline-offset-4 hover:decoration-l-aqua"
            >
              {t.leadLink}
            </a>
          </p>
        </div>
        <div className="border-t border-line">
          {t.items.map((item) => (
            <details key={item.q} className="group border-b border-line">
              <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-6 py-5 text-left">
                <span className="font-sora text-[17px] font-semibold leading-snug tracking-[-0.01em] text-l-ink sm:text-lg">
                  {item.q}
                </span>
                <span
                  aria-hidden
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-l-aqua ring-1 ring-inset ring-l-teal/60 transition-colors group-hover:bg-l-ocean"
                >
                  <PlusIcon size={16} className="l-faq-icon" />
                </span>
              </summary>
              <p className={cn(type.body, 'max-w-[62ch] pb-6 pr-12 text-l-mist')}>{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export function EarlyAccess({ locale }: { locale: Locale }) {
  const t = content[locale].access;
  return (
    <section id="lista" aria-labelledby="access-title" className="landing-hero-glow bg-surface-100">
      <div
        className={cn(frame, band, 'grid items-start gap-12 lg:grid-cols-[1fr_520px] lg:gap-16')}
      >
        <div className="min-w-0 lg:sticky lg:top-28">
          <h2
            id="access-title"
            data-reveal
            className="font-sora text-[clamp(2.25rem,5vw,3.75rem)] font-semibold leading-[1.04] tracking-[-0.03em] text-l-ink"
          >
            {t.heading}
          </h2>
          <p data-reveal className={cn(type.lead, 'mt-6 max-w-md text-l-mist')}>
            {t.text}
          </p>
          <ul data-reveal className="mt-8 space-y-3">
            {t.points.map((pt) => (
              <li key={pt} className={cn(type.body, 'flex items-start gap-3 text-l-ink')}>
                <CheckIcon className="mt-1 shrink-0 text-l-aqua" />
                <span>{pt}</span>
              </li>
            ))}
          </ul>
        </div>
        <div
          data-ui
          className="w-full rounded-[20px] bg-l-midnight p-5 text-l-ink ring-1 ring-inset ring-l-teal/50 sm:p-8"
        >
          <WaitlistForm locale={locale} />
        </div>
      </div>
    </section>
  );
}

export function LandingFooter({ locale, base = '' }: { locale: Locale; base?: string }) {
  const t = content[locale];
  const f = t.footer;
  return (
    <footer className="border-t border-line bg-l-midnight">
      <div className={cn(frame, 'pb-10 pt-16')}>
        <div className="grid gap-12 lg:grid-cols-[1.6fr_3fr]">
          <div className="max-w-sm">
            <span className="landing-logo text-l-ink">
              <FondealoLogo size={30} />
            </span>
            <p className={cn(type.meta, 'mt-5 text-l-mist')}>{f.tagline}</p>
            <a
              href={t.header.switchHref}
              hrefLang={t.header.switchLang}
              lang={t.header.switchLang}
              className="mt-5 inline-flex min-h-11 items-center text-sm font-semibold text-l-ink underline decoration-l-teal underline-offset-4 hover:decoration-l-ink"
            >
              {t.header.switchAria}
            </a>
          </div>
          <nav aria-label={f.aria} className="grid grid-cols-2 gap-10 sm:grid-cols-3">
            {f.columns.map((col) => (
              <div key={col.title}>
                <p className="text-sm font-semibold text-l-ink">{col.title}</p>
                <ul className="mt-3 space-y-1">
                  {col.links.map((l) => (
                    <li key={l.href}>
                      {l.external ? (
                        <a
                          href={l.href}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex min-h-10 items-center text-sm text-l-mist transition-colors hover:text-l-ink"
                        >
                          {l.label}
                          <span className="sr-only">{f.newTab}</span>
                        </a>
                      ) : l.href.startsWith('#') ? (
                        <a
                          href={at(base, l.href)}
                          className="inline-flex min-h-10 items-center text-sm text-l-mist transition-colors hover:text-l-ink"
                        >
                          {l.label}
                        </a>
                      ) : (
                        <Link
                          href={l.href}
                          className="inline-flex min-h-10 items-center text-sm text-l-mist transition-colors hover:text-l-ink"
                        >
                          {l.label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <div className="mt-14 flex flex-col gap-3 border-t border-line pt-6 text-sm text-l-mist sm:flex-row sm:items-start sm:justify-between sm:gap-10">
          <p className="max-w-2xl">{f.disclaimer}</p>
          <p className="shrink-0">{f.rights}</p>
        </div>
      </div>
    </footer>
  );
}
