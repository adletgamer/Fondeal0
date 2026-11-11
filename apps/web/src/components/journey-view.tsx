import Link from 'next/link';
import type { appTranslator } from '@/lib/app-copy';
import type { JourneyStepState } from '@/lib/business-journey';
import { ArrowRight, Check, Lock } from './icons';

type Translate = ReturnType<typeof appTranslator>;

/** What any role's journey needs to render; step keys are role-specific. */
export interface Journey {
  steps: {
    key: string;
    title: string;
    detail: string;
    state: JourneyStepState;
    /** Absent while the step has no page yet. */
    href?: string;
  }[];
  focus: {
    step: string;
    position: number;
    title: string;
    body: string;
    action: { href: string; label: string } | null;
  };
}

const STATE_LABEL: Record<JourneyStepState, string> = {
  done: 'Listo',
  current: 'Te toca',
  waiting: 'En revisión',
  attention: 'Requiere tu atención',
  blocked: 'Bloqueado',
  upcoming: 'Más adelante',
};

const MARKER: Record<JourneyStepState, string> = {
  done: 'border-brand-fill bg-brand-fill text-on-brand',
  current: 'border-ink bg-ink text-surface-0',
  waiting: 'border-info-text bg-info-soft text-info-text',
  attention: 'border-danger-text bg-danger-soft text-danger-text',
  blocked: 'border-line-strong bg-surface-200 text-ink-muted',
  upcoming: 'border-line-strong bg-surface-0 text-ink-faint',
};

const STATE_TEXT: Record<JourneyStepState, string> = {
  done: 'text-brand-text',
  current: 'text-ink',
  waiting: 'text-info-text',
  attention: 'text-danger-text',
  blocked: 'text-ink-muted',
  upcoming: 'text-ink-faint',
};

/**
 * A role's home: one focus panel that says what to do now, and the steps
 * that explain why. Status words are always written out, so meaning
 * never depends on color alone.
 */
export function JourneyView({ journey, t }: { journey: Journey; t: Translate }) {
  const { focus, steps } = journey;
  const doneCount = steps.filter((s) => s.state === 'done').length;
  const total = steps.length;

  return (
    <section aria-labelledby="journey-focus-title" className="grid gap-5">
      <div className="relative overflow-hidden rounded-[1.75rem] border border-white/10 bg-night-900 p-6 text-white shadow-soft sm:p-9">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-24 -top-32 h-80 w-80 rounded-full bg-[radial-gradient(closest-side,rgba(52,211,153,0.28),transparent)]"
        />
        <div className="relative grid gap-8 lg:grid-cols-[1fr_auto] lg:items-end">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-emerald-200/90">
              {t('Paso {n} de {total}', { n: focus.position, total })}
            </p>
            <h2
              id="journey-focus-title"
              className="mt-3 text-balance text-2xl font-semibold leading-tight tracking-tight sm:text-[2rem]"
            >
              {t(focus.title)}
            </h2>
            <p className="mt-3 max-w-xl text-pretty leading-relaxed text-white/75">
              {t(focus.body)}
            </p>
            {focus.action ? (
              <Link
                href={focus.action.href}
                className="mt-7 inline-flex min-h-11 items-center gap-2 rounded-full bg-[#34d399] px-6 text-sm font-semibold text-[#06281c] transition-colors hover:bg-[#6ee7b7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
              >
                {t(focus.action.label)}
                <ArrowRight width={16} height={16} aria-hidden />
              </Link>
            ) : null}
          </div>
          <div
            className="flex items-center gap-1.5"
            role="img"
            aria-label={t('{done} de {total} pasos listos', { done: doneCount, total })}
          >
            {steps.map((s) => (
              <span
                key={s.key}
                className={`h-1.5 w-10 rounded-full sm:w-14 ${
                  s.state === 'done'
                    ? 'bg-[#34d399]'
                    : s.key === focus.step
                      ? 'bg-white'
                      : 'bg-white/15'
                }`}
              />
            ))}
          </div>
        </div>
      </div>

      <ol className="grid gap-px overflow-hidden rounded-[1.5rem] border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((step, i) => {
          const isFocus = step.key === focus.step;
          const body = (
            <>
              <span
                aria-hidden
                className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border text-sm font-semibold tabular-nums ${MARKER[step.state]}`}
              >
                {step.state === 'done' ? (
                  <Check width={14} height={14} />
                ) : step.state === 'blocked' ? (
                  <Lock width={14} height={14} />
                ) : (
                  i + 1
                )}
              </span>
              <span className="min-w-0">
                <span
                  className={`block font-semibold text-ink ${step.href ? 'group-hover:underline group-hover:underline-offset-4' : ''}`}
                >
                  {t(step.title)}
                </span>
                <span className={`mt-0.5 block text-sm font-medium ${STATE_TEXT[step.state]}`}>
                  {t(STATE_LABEL[step.state])}
                </span>
                <span className="mt-2 block text-sm leading-relaxed text-ink-muted">
                  {t(step.detail)}
                </span>
              </span>
            </>
          );
          return (
            <li key={step.key} className="bg-white">
              {step.href ? (
                <Link
                  href={step.href}
                  aria-current={isFocus ? 'step' : undefined}
                  className={`group flex h-full gap-4 p-5 transition-colors hover:bg-surface-200 focus-visible:relative focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-ring ${
                    isFocus ? 'bg-surface-200' : ''
                  }`}
                >
                  {body}
                </Link>
              ) : (
                <div
                  aria-current={isFocus ? 'step' : undefined}
                  className={`flex h-full gap-4 p-5 ${isFocus ? 'bg-surface-200' : ''}`}
                >
                  {body}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
