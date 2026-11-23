import type { CSSProperties } from 'react';
import Link from 'next/link';
import { cn } from '@fondealo/ui';
import { FondealoLogo } from '@/components/brand/mark';
import { AudienceSwitch } from './audience-switch';
import { content, LEVELS, type LayerId, type Locale } from './content';
import { DotGlobe } from './dot-globe';
import { ArrowIcon, CheckIcon, CrossIcon, LayerIcon, LockIcon, PlusIcon } from './icons';
import { MobileNav } from './mobile-nav';
import { NavShell } from './nav-shell';
import { PassportExplorer } from './passport-explorer';
import { StatusChip } from './status-chip';
import { TrustPanels } from './trust-panels';
import { band, frame, type } from './type';
import { WaitlistForm } from './waitlist-form';
import { WhyArt } from './why-art';

/** Stagger index for entrances (see globals.css). */
const stagger = (i: number) => ({ '--i': i }) as CSSProperties;

/**
 * `base` prefixes in-page anchors so the header and footer also work from the
 * legal pages: '' on the landing itself, '/' or '/en' elsewhere.
 */
const at = (base: string, href: string) => (href.startsWith('#') ? `${base}${href}` : href);

const LAYERS: LayerId[] = ['identity', 'compliance', 'financial', 'operations', 'growth'];

/** Primary action: a light button on the dark page. */
const primary =
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-l-ink font-semibold text-l-midnight transition-colors duration-150 hover:bg-white';
const secondary =
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-semibold text-l-ink ring-1 ring-inset ring-l-teal/70 transition-colors duration-150 hover:bg-l-ocean hover:ring-l-blue';

export function LandingHeader({ locale, base = '' }: { locale: Locale; base?: string }) {
  const t = content[locale];
  const home = locale === 'en' ? '/en' : '/';
  return (
    <NavShell>
      <Link
        href={home}
        aria-label={t.header.home}
        className="landing-logo shrink-0 rounded-lg text-l-ink"
      >
        <FondealoLogo size={28} />
      </Link>
      <nav aria-label={t.header.navAria} className="hidden items-center gap-1 xl:flex">
        {t.nav.map((n) => (
          <a
            key={n.href}
            href={at(base, n.href)}
            className="whitespace-nowrap rounded-lg px-3 py-2 text-[15px] font-medium text-l-ink/80 transition-colors duration-150 hover:text-l-ink"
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
          className="hidden h-10 min-w-10 items-center justify-center rounded-lg px-2 text-sm font-semibold text-l-mist transition-colors hover:text-l-ink sm:inline-flex"
        >
          {t.header.switchLabel}
        </a>
        <Link
          href="/onboarding"
          className="hidden h-10 items-center whitespace-nowrap rounded-lg px-3 text-[15px] font-medium text-l-ink/80 transition-colors hover:text-l-ink md:inline-flex"
        >
          {t.header.signIn}
        </Link>
        <a href={at(base, '#lista')} className={cn(primary, 'h-10 px-4 text-[15px]')}>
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
    </NavShell>
  );
}

export function Hero({ locale }: { locale: Locale }) {
  const t = content[locale].hero;
  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden">
      <div className={cn(frame, 'pb-20 pt-6 sm:pb-24 lg:pt-2')}>
        <p className="l-rise mx-auto flex w-fit items-center gap-2 rounded-full bg-l-ocean/70 px-4 py-1.5 text-sm font-medium text-l-ink ring-1 ring-inset ring-l-teal/50">
          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-l-aqua" />
          {t.eyebrow}
        </p>

        <div className="relative mt-8 lg:mt-0">
          <h1
            id="hero-title"
            className="relative z-10 text-balance text-center font-sora text-[clamp(2.4rem,7.5vw,3.5rem)] font-semibold leading-[1.04] tracking-[-0.035em] text-l-ink lg:pointer-events-none lg:absolute lg:inset-x-0 lg:top-1/2 lg:flex lg:-translate-y-1/2 lg:items-center lg:justify-between lg:text-left lg:text-[clamp(2.4rem,3.7vw,3.6rem)]"
          >
            <span className="block overflow-hidden pb-[0.08em] lg:max-w-[5.6em]">
              <span className="l-line" style={stagger(0)}>
                {t.lines[0]}
              </span>
            </span>{' '}
            <span className="block overflow-hidden pb-[0.08em] text-l-aqua lg:max-w-[4.6em] lg:text-right">
              <span className="l-line" style={stagger(1)}>
                {t.lines[1]}
              </span>
            </span>
          </h1>
          <DotGlobe
            label={t.globe}
            marker={t.globeMarker}
            className="l-globe mx-auto mt-6 w-full max-w-[min(86vw,420px)] lg:mt-0 lg:max-w-[min(40vw,500px)]"
          />
        </div>
        <p className="l-rise -mt-2 text-center text-sm font-medium text-l-mist" style={stagger(0)}>
          {t.globeNote}
        </p>

        <p
          className={cn(
            type.lead,
            'l-rise mx-auto mt-8 max-w-[44rem] text-pretty text-center text-l-mist',
          )}
          style={stagger(1)}
        >
          {t.lead}
        </p>
        <div
          className="l-rise mt-9 flex flex-wrap items-center justify-center gap-3"
          style={stagger(2)}
        >
          <a href="#lista" className={cn(primary, 'group h-14 px-7 text-base')}>
            {t.cta}
            <ArrowIcon className="transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none" />
          </a>
          <a
            href="/diagnostico-empresarial"
            hrefLang={locale === 'en' ? 'es' : undefined}
            className={cn(secondary, 'h-14 px-7 text-base')}
          >
            {t.secondary}
          </a>
        </div>
        <p className={cn(type.meta, 'l-rise mt-5 text-center text-l-mist')} style={stagger(3)}>
          {t.note}
        </p>
      </div>
    </section>
  );
}

export function Why({ locale }: { locale: Locale }) {
  const t = content[locale].why;
  return (
    <section id="por-que" aria-labelledby="why-title" className="border-t border-line">
      <div className={cn(frame, band)}>
        <div className="grid gap-6 lg:grid-cols-[5fr_7fr] lg:items-end lg:gap-16">
          <h2 id="why-title" data-reveal className={cn(type.h2, 'text-balance text-l-ink')}>
            {t.heading}
          </h2>
          <p data-reveal className={cn(type.lead, 'max-w-2xl text-l-mist')}>
            {t.lead}
          </p>
        </div>
        <ul className="mt-14 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
          {t.items.map((item, i) => (
            <li key={item.id} data-reveal style={stagger(i)} className="why-card">
              <div className="why-panel aspect-[4/3] overflow-hidden rounded-[22px] p-1">
                <WhyArt id={item.id} />
              </div>
              <h3 className={cn(type.h3, 'mt-6 text-l-ink')}>{item.title}</h3>
              <p className={cn(type.body, 'mt-2 text-l-mist')}>{item.text}</p>
            </li>
          ))}
        </ul>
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
      className="l-band-alt border-t border-line"
    >
      <div className={cn(frame, band)}>
        <div className="max-w-3xl">
          <h2 id="platform-title" data-reveal className={cn(type.h2, 'text-balance text-l-ink')}>
            {p.heading}
          </h2>
          <p data-reveal className={cn(type.lead, 'mt-5 text-l-mist')}>
            {p.lead}
          </p>
        </div>
        <div data-reveal className="mt-14">
          <PassportExplorer platform={p} layerNames={t.layerNames} states={t.states} />
        </div>
        <div data-reveal className="mt-16 border-t border-line pt-10">
          <h3 className="text-sm font-semibold text-l-ink">{p.statesTitle}</h3>
          <dl className="mt-6 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {[...LEVELS, 'pending' as const].map((s) => (
              <div key={s}>
                <dt>
                  <StatusChip state={s} label={t.states[s].label} />
                </dt>
                <dd className={cn(type.body, 'mt-3 text-l-mist')}>{t.states[s].text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}

export function Journeys({ locale }: { locale: Locale }) {
  const t = content[locale].journeys;
  return (
    <section id="soluciones" aria-labelledby="journeys-title" className="border-t border-line">
      <div className={cn(frame, band)}>
        <div className="max-w-2xl">
          <h2 id="journeys-title" data-reveal className={cn(type.h2, 'text-balance text-l-ink')}>
            {t.heading}
          </h2>
          <p data-reveal className={cn(type.lead, 'mt-5 text-l-mist')}>
            {t.lead}
          </p>
        </div>
        <div data-reveal className="mt-10">
          <AudienceSwitch label={t.switchAria} paths={t.paths} />
        </div>
      </div>
    </section>
  );
}

export function Steps({ locale }: { locale: Locale }) {
  const t = content[locale].steps;
  return (
    <section
      id="como-funciona"
      aria-labelledby="steps-title"
      className="l-band-alt border-t border-line"
    >
      <div className={cn(frame, band)}>
        <div className="max-w-2xl">
          <h2 id="steps-title" data-reveal className={cn(type.h2, 'text-l-ink')}>
            {t.heading}
          </h2>
          <p data-reveal className={cn(type.lead, 'mt-5 text-l-mist')}>
            {t.lead}
          </p>
        </div>
        <ol className="relative mt-14 grid gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
          {/* The rail joining the steps, lit up to the last one available. */}
          <span
            aria-hidden
            className="absolute left-0 right-0 top-6 hidden h-px bg-l-slate lg:block"
          />
          <span
            aria-hidden
            className="absolute left-0 top-6 hidden h-px w-[37.5%] bg-l-electric lg:block"
          />
          {t.items.map((step, i) => (
            <li key={step.title} data-reveal style={stagger(i)} className="relative">
              <span
                aria-hidden
                className={cn(
                  'relative grid h-12 w-12 place-items-center rounded-full font-sora text-lg font-semibold ring-1 ring-inset',
                  step.live
                    ? 'bg-l-electric text-l-midnight ring-l-electric'
                    : 'bg-l-midnight text-l-mist ring-l-slate',
                )}
              >
                {i + 1}
              </span>
              <h3 className={cn(type.h3, 'mt-6 text-l-ink')}>{step.title}</h3>
              <p className={cn(type.body, 'mt-2 text-l-mist')}>{step.text}</p>
              <p
                className={cn(
                  'mt-4 inline-flex items-center gap-2 rounded-full px-3 py-1 text-[13px] font-semibold ring-1 ring-inset',
                  step.live ? 'text-l-aqua ring-l-electric/50' : 'text-l-mist ring-l-slate',
                )}
              >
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
    <section id="confianza" aria-labelledby="trust-title" className="border-t border-line">
      <div className={cn(frame, band)}>
        <div className="grid gap-6 lg:grid-cols-[5fr_7fr] lg:items-end lg:gap-16">
          <h2 id="trust-title" data-reveal className={cn(type.h2, 'text-balance text-l-ink')}>
            {tr.heading}
          </h2>
          <p data-reveal className={cn(type.lead, 'max-w-2xl text-l-mist')}>
            {tr.lead}
          </p>
        </div>
        <div data-reveal className="mt-14">
          <TrustPanels items={tr.principles} />
        </div>

        <div
          data-reveal
          className="mt-8 rounded-[24px] bg-l-ocean/50 p-5 ring-1 ring-inset ring-l-teal/40 sm:p-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="inline-flex items-center gap-2 rounded-full border border-dashed border-l-blue/60 px-3 py-1 text-[13px] font-semibold text-l-blue">
              {tr.conceptLabel}
            </p>
            <p className="inline-flex items-center gap-2 text-sm font-medium text-l-mist">
              <span aria-hidden className="h-2 w-2 rounded-full bg-l-blue" />
              {tr.stellar}
            </p>
          </div>
          <p className="sr-only">{tr.tableCaption}</p>
          <ul className="mt-5 grid gap-4 md:grid-cols-3">
            {tr.recipients.map((r) => (
              <li
                key={r.kind}
                className="rounded-2xl bg-l-midnight/70 p-5 ring-1 ring-inset ring-line"
              >
                <p className={cn(type.body, 'font-semibold text-l-ink')}>{r.kind}</p>
                <ul className="mt-3 grid gap-1.5">
                  {LAYERS.map((id) => {
                    const sees = r.layers.includes(id);
                    return (
                      <li
                        key={id}
                        className={cn(
                          'flex items-center gap-2 text-sm',
                          sees ? 'text-l-ink' : 'text-l-mist line-through decoration-l-mist/60',
                        )}
                      >
                        {sees ? (
                          <LayerIcon id={id} size={16} className="text-l-aqua" />
                        ) : (
                          <LockIcon className="ml-px" />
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
          <p className={cn(type.meta, 'mt-5 text-l-mist')}>{tr.conceptNote}</p>
        </div>
      </div>
    </section>
  );
}

export function Capital({ locale }: { locale: Locale }) {
  const t = content[locale].capital;
  return (
    <section
      id="capital"
      aria-labelledby="capital-title"
      className="l-band-alt border-t border-line"
    >
      <div className={cn(frame, band)}>
        <div className="max-w-3xl">
          <h2 id="capital-title" data-reveal className={cn(type.h2, 'text-balance text-l-ink')}>
            {t.heading}
          </h2>
          <p data-reveal className={cn(type.lead, 'mt-5 text-l-mist')}>
            {t.lead}
          </p>
        </div>
        <div
          data-reveal
          className="mt-12 grid overflow-hidden rounded-[24px] ring-1 ring-inset ring-l-teal/50 lg:grid-cols-2"
        >
          <div className="bg-l-ocean/70 p-6 sm:p-10">
            <h3 className={cn(type.h3, 'text-l-ink')}>{t.doTitle}</h3>
            <ul className="mt-6 divide-y divide-l-teal/30">
              {t.doItems.map((item) => (
                <li key={item} className={cn(type.body, 'flex items-start gap-3 py-4 text-l-ink')}>
                  <CheckIcon className="mt-1 shrink-0 text-l-aqua" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="border-t border-l-teal/45 bg-l-midnight/60 p-6 sm:p-10 lg:border-l lg:border-t-0">
            <h3 className={cn(type.h3, 'text-l-ink')}>{t.notTitle}</h3>
            <ul className="mt-6 divide-y divide-line">
              {t.notItems.map((item) => (
                <li key={item} className={cn(type.body, 'flex items-start gap-3 py-4 text-l-ink')}>
                  <CrossIcon className="mt-1 shrink-0 text-l-mist" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <p className={cn(type.meta, 'mt-5 max-w-3xl text-l-mist')}>{t.note}</p>
        <aside
          aria-label={t.disclaimerTitle}
          className="mt-6 max-w-3xl rounded-2xl bg-l-ocean/60 p-5 ring-1 ring-inset ring-l-teal/50 sm:p-6"
        >
          <p className="font-sora text-base font-semibold text-l-ink">{t.disclaimerTitle}</p>
          <p className={cn(type.meta, 'mt-2 text-l-mist')}>{t.disclaimer}</p>
        </aside>
      </div>
    </section>
  );
}

export function Faq({ locale }: { locale: Locale }) {
  const t = content[locale].faq;
  return (
    <section id="faq" aria-labelledby="faq-title" className="border-t border-line">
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
    <section id="lista" aria-labelledby="access-title" className="l-band-alt border-t border-line">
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
          className="w-full rounded-[24px] bg-l-midnight p-5 text-l-ink ring-1 ring-inset ring-l-teal/50 sm:p-8"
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
                      {l.href.startsWith('#') ? (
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
