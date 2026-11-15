'use client';

import Link from 'next/link';
import { useEffect, useMemo, useReducer, useRef, useState, type Dispatch } from 'react';
import { cn } from '@fondealo/ui';
import { WaitlistForm } from '@/components/landing/waitlist-form';
import { READINESS_VERSION, answerValue, scoreAssessment } from '@/lib/readiness/assessment';
import { track, type ReadinessEventParams } from '@/lib/readiness/analytics';
import { attributionFromUrl, type Attribution } from '@/lib/readiness/attribution';
import {
  INITIAL_FLOW,
  TOTAL_QUESTIONS,
  canContinue,
  completeAnswers,
  flowReducer,
  type FlowAction,
  type FlowState,
} from '@/lib/readiness/flow';
import {
  ANSWER_CODES,
  BAND_COPY,
  LEVEL_LABELS,
  PASSPORT_COPY,
  QUESTIONS,
  READINESS_DISCLAIMER,
  READINESS_SEGMENTS,
  SEGMENT_OPTIONS,
  STARTUP_STAGES,
  STARTUP_STAGE_LABELS,
  waitlistProfileFor,
} from '@/lib/readiness/questions';

/** Manrope for headlines (brief §10); body stays in the site's text face. */
const display = '[font-family:var(--font-manrope),system-ui,sans-serif]';

const primary =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-l-ink px-6 text-[15px] font-semibold text-l-midnight transition-colors duration-150 hover:bg-white disabled:cursor-not-allowed disabled:bg-l-slate disabled:text-l-mist';
const quiet =
  'inline-flex min-h-12 items-center justify-center rounded-xl px-4 text-[15px] font-medium text-l-mist transition-colors duration-150 hover:text-l-ink';

const EMPTY_ATTRIBUTION: Attribution = {
  utmSource: null,
  utmMedium: null,
  utmCampaign: null,
  utmContent: null,
  utmTerm: null,
  landingPath: null,
};

/** Three short bars: how organized one answer or dimension is. Shape, not colour, carries it. */
function LevelBars({ value, className }: { value: 0 | 1 | 2; className?: string }) {
  return (
    <span aria-hidden className={cn('inline-flex items-end gap-[3px]', className)}>
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className={cn(
            'w-[5px] rounded-sm',
            i === 0 ? 'h-2' : i === 1 ? 'h-3' : 'h-4',
            i < value + 1 && value > 0 ? 'bg-l-aqua' : 'bg-l-teal/60',
            value === 0 && i === 0 ? 'bg-l-mist' : '',
          )}
        />
      ))}
    </span>
  );
}

function Check() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" aria-hidden className="shrink-0">
      <path
        d="m3.5 8.5 3 3 6-7"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Controls({
  onBack,
  onNext,
  nextLabel,
  nextDisabled,
  hint,
}: {
  onBack: () => void;
  onNext: () => void;
  nextLabel: string;
  nextDisabled: boolean;
  hint: string;
}) {
  return (
    <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
      <button type="button" onClick={onBack} className={quiet}>
        Atrás
      </button>
      <div className="flex flex-col items-stretch gap-2 sm:items-end">
        <button
          type="button"
          onClick={onNext}
          disabled={nextDisabled}
          aria-describedby={nextDisabled ? 'readiness-next-hint' : undefined}
          className={primary}
        >
          {nextLabel}
        </button>
        {nextDisabled ? (
          <p id="readiness-next-hint" className="text-sm text-l-mist">
            {hint}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** A radio input dressed as a full-width card; the native control keeps keyboard and screen readers. */
function OptionCard({
  name,
  value,
  checked,
  onSelect,
  children,
}: {
  name: string;
  value: string;
  checked: boolean;
  onSelect: () => void;
  children: React.ReactNode;
}) {
  return (
    <label
      className={cn(
        'group relative flex min-h-14 cursor-pointer items-start gap-4 rounded-2xl p-4 ring-1 ring-inset transition-colors duration-150 sm:p-5',
        checked ? 'bg-l-ocean ring-2 ring-l-aqua' : 'ring-l-teal/60 hover:bg-l-ocean/60',
        'has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-l-ink',
      )}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onSelect}
        className="peer sr-only"
      />
      <span
        aria-hidden
        className={cn(
          'mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full ring-2 ring-inset',
          checked ? 'bg-l-aqua ring-l-aqua' : 'ring-l-mist',
        )}
      >
        {checked ? <span className="h-2 w-2 rounded-full bg-l-midnight" /> : null}
      </span>
      <span className="min-w-0 flex-1">{children}</span>
    </label>
  );
}

export interface ReadinessCheckViewProps {
  state: FlowState;
  dispatch: Dispatch<FlowAction>;
  attribution?: Attribution;
  headingRef?: React.Ref<HTMLHeadingElement>;
  onEvent?: (event: Parameters<typeof track>[0]) => void;
}

/** Pure view of every screen, so each state renders and tests without a browser. */
export function ReadinessCheckView({
  state,
  dispatch,
  attribution = EMPTY_ATTRIBUTION,
  headingRef,
  onEvent = () => {},
}: ReadinessCheckViewProps) {
  const answers = completeAnswers(state);
  const result = useMemo(
    () =>
      state.stage === 'result' && state.segment && answers
        ? scoreAssessment(state.segment, answers)
        : null,
    [state.stage, state.segment, answers],
  );

  if (state.stage === 'intro') {
    return (
      <div className="motion-safe:animate-[readiness-in_240ms_ease-out]">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className={cn(
            display,
            'text-[clamp(2.5rem,6vw,4rem)] font-bold leading-[1.02] tracking-[-0.035em] text-l-ink focus:outline-none',
          )}
        >
          Business Readiness Check
        </h1>
        <p
          className={cn(
            display,
            'mt-5 max-w-2xl text-balance text-[clamp(1.375rem,2.6vw,1.875rem)] font-semibold leading-tight tracking-[-0.02em] text-l-aqua',
          )}
        >
          ¿Qué tan organizada está la información de tu empresa?
        </p>
        <p className="mt-5 max-w-xl text-lg leading-relaxed text-l-mist">
          Evalúa cómo organizas tu identidad empresarial, actividad, información financiera y
          evidencias.
        </p>
        <ul className="mt-8 grid max-w-xl gap-x-6 gap-y-3 text-[15px] text-l-ink sm:grid-cols-2">
          {[
            'Evaluación gratuita.',
            'Aproximadamente 2 minutos.',
            'No necesitas subir documentos.',
            'Resultado orientativo e inmediato.',
          ].map((item) => (
            <li key={item} className="flex items-center gap-2.5">
              <span className="text-l-aqua">
                <Check />
              </span>
              {item}
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => {
            onEvent('readiness_started');
            dispatch({ type: 'start' });
          }}
          className={cn(primary, 'mt-10 w-full sm:w-auto')}
        >
          Comenzar diagnóstico
        </button>

        <div className="mt-14 border-t border-l-teal/50 pt-8">
          <h2 className="text-sm font-semibold text-l-ink">Qué vas a revisar</h2>
          <ol className="mt-4 grid gap-x-8 gap-y-2 text-[15px] text-l-mist sm:grid-cols-2">
            {QUESTIONS.map((q, i) => (
              <li key={q.dimension} className="flex gap-3">
                <span className="w-4 shrink-0 tabular-nums text-l-teal">{i + 1}</span>
                {q.label}
              </li>
            ))}
          </ol>
        </div>
      </div>
    );
  }

  if (state.stage === 'segment') {
    return (
      <div className="motion-safe:animate-[readiness-in_240ms_ease-out]">
        <fieldset>
          <legend className="w-full">
            <h2
              ref={headingRef}
              tabIndex={-1}
              className={cn(
                display,
                'text-[clamp(1.75rem,3.6vw,2.5rem)] font-bold leading-tight tracking-[-0.025em] text-l-ink focus:outline-none',
              )}
            >
              ¿Qué describe mejor a tu empresa?
            </h2>
            <p className="mt-3 text-[15px] text-l-mist">
              Adaptamos las preguntas a tu tipo de empresa.
            </p>
          </legend>
          <div className="mt-8 grid gap-3 sm:grid-cols-2">
            {READINESS_SEGMENTS.map((seg) => (
              <OptionCard
                key={seg}
                name="readiness-segment"
                value={seg}
                checked={state.segment === seg}
                onSelect={() => dispatch({ type: 'chooseSegment', segment: seg })}
              >
                <span className={cn(display, 'block text-xl font-bold text-l-ink')}>
                  {SEGMENT_OPTIONS[seg].title}
                </span>
                <span className="mt-2 block space-y-1 text-[15px] text-l-mist">
                  {SEGMENT_OPTIONS[seg].examples.map((ex) => (
                    <span key={ex} className="block">
                      {ex}
                    </span>
                  ))}
                </span>
              </OptionCard>
            ))}
          </div>
        </fieldset>

        {state.segment === 'Startup' ? (
          <fieldset className="mt-10">
            <legend className="text-lg font-semibold text-l-ink">
              ¿En qué etapa está tu startup?
            </legend>
            <div className="mt-4 grid gap-3">
              {STARTUP_STAGES.map((stage) => (
                <OptionCard
                  key={stage}
                  name="readiness-stage"
                  value={stage}
                  checked={state.startupStage === stage}
                  onSelect={() => dispatch({ type: 'chooseStage', stage })}
                >
                  <span className="block text-[15px] font-medium text-l-ink">
                    {STARTUP_STAGE_LABELS[stage]}
                  </span>
                </OptionCard>
              ))}
            </div>
          </fieldset>
        ) : null}

        <Controls
          onBack={() => dispatch({ type: 'back' })}
          onNext={() => dispatch({ type: 'confirmSegment' })}
          nextLabel="Continuar"
          nextDisabled={!canContinue(state)}
          hint={
            state.segment === 'Startup'
              ? 'Elige la etapa de tu startup para continuar.'
              : 'Elige una opción para continuar.'
          }
        />
      </div>
    );
  }

  if (state.stage === 'question' && state.segment) {
    const q = QUESTIONS[state.index]!;
    const chosen = state.answers[q.dimension];
    const last = state.index === TOTAL_QUESTIONS - 1;
    return (
      <div key={state.index} className="motion-safe:animate-[readiness-in_240ms_ease-out]">
        <div className="flex items-baseline justify-between gap-4 text-sm">
          <p className="font-semibold text-l-ink">
            Pregunta {state.index + 1} de {TOTAL_QUESTIONS}
          </p>
          <p className="text-l-mist">{q.label}</p>
        </div>
        <div
          role="progressbar"
          aria-label="Progreso del diagnóstico"
          aria-valuemin={1}
          aria-valuemax={TOTAL_QUESTIONS}
          aria-valuenow={state.index + 1}
          aria-valuetext={`Pregunta ${state.index + 1} de ${TOTAL_QUESTIONS}`}
          className="mt-3 grid grid-cols-6 gap-1.5"
        >
          {QUESTIONS.map((item, i) => (
            <span
              key={item.dimension}
              className={cn(
                'h-1.5 rounded-full',
                i < state.index ? 'bg-l-aqua' : i === state.index ? 'bg-l-ink' : 'bg-l-teal/50',
              )}
            />
          ))}
        </div>

        <fieldset className="mt-10">
          <legend className="w-full">
            <h2
              ref={headingRef}
              tabIndex={-1}
              className={cn(
                display,
                'text-balance text-[clamp(1.5rem,3.2vw,2.125rem)] font-bold leading-[1.15] tracking-[-0.02em] text-l-ink focus:outline-none',
              )}
            >
              {q.prompt[state.segment]}
            </h2>
          </legend>
          <div className="mt-8 grid gap-3">
            {ANSWER_CODES.map((code) => (
              <OptionCard
                key={code}
                name={`readiness-${q.dimension}`}
                value={code}
                checked={chosen === code}
                onSelect={() => dispatch({ type: 'answer', code })}
              >
                <span className="flex items-center justify-between gap-4">
                  <span className="text-[16px] font-medium leading-snug text-l-ink">
                    {q.answers[code]}
                  </span>
                  <LevelBars value={answerValue(code)} className="shrink-0" />
                </span>
              </OptionCard>
            ))}
          </div>
        </fieldset>

        <Controls
          onBack={() => dispatch({ type: 'back' })}
          onNext={() => {
            if (last) onEvent('readiness_completed');
            dispatch({ type: 'next' });
          }}
          nextLabel={last ? 'Ver mi resultado' : 'Continuar'}
          nextDisabled={!canContinue(state)}
          hint="Elige una respuesta para continuar."
        />
      </div>
    );
  }

  if (state.stage === 'result' && result && state.segment && answers) {
    const band = BAND_COPY[result.band];
    const segment = state.segment;
    const hiddenFields: Record<string, string> = {
      readinessVersion: READINESS_VERSION,
      readinessSegment: segment,
      readinessStage: state.startupStage ?? '',
      readinessAnswers: JSON.stringify(answers),
      ...Object.fromEntries(Object.entries(attribution).flatMap(([k, v]) => (v ? [[k, v]] : []))),
    };
    return (
      <div className="motion-safe:animate-[readiness-in_240ms_ease-out]">
        <p className="text-sm font-medium text-l-mist">Tu resultado orientativo</p>
        <h2
          ref={headingRef}
          tabIndex={-1}
          className={cn(
            display,
            'mt-3 text-balance text-[clamp(2rem,4.6vw,3.25rem)] font-bold leading-[1.05] tracking-[-0.03em] text-l-ink focus:outline-none',
          )}
        >
          {band.title}
        </h2>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-l-mist">{band.body[segment]}</p>
        <p
          id="readiness-disclaimer"
          className="mt-6 max-w-2xl rounded-xl bg-l-ocean/70 p-4 text-sm leading-relaxed text-l-mist ring-1 ring-inset ring-l-teal/50"
        >
          {READINESS_DISCLAIMER}
        </p>

        <section aria-labelledby="readiness-dimensions" className="mt-12">
          <h3 id="readiness-dimensions" className={cn(display, 'text-xl font-bold text-l-ink')}>
            Tus seis dimensiones
          </h3>
          <ul className="mt-5 divide-y divide-l-teal/40 border-y border-l-teal/40">
            {result.dimensions.map((d) => {
              const q = QUESTIONS.find((item) => item.dimension === d.dimension)!;
              return (
                <li
                  key={d.dimension}
                  className="flex items-center justify-between gap-4 py-3.5 text-[15px]"
                >
                  <span className="text-l-ink">{q.label}</span>
                  <span className="flex items-center gap-3">
                    <span
                      className={cn(
                        'text-right',
                        d.value === 2
                          ? 'text-l-aqua'
                          : d.value === 1
                            ? 'text-l-ink'
                            : 'text-l-mist',
                      )}
                    >
                      {LEVEL_LABELS[d.answer]}
                    </span>
                    <LevelBars value={d.value} />
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-labelledby="readiness-priorities" className="mt-12">
          <h3 id="readiness-priorities" className={cn(display, 'text-xl font-bold text-l-ink')}>
            {result.priorities.length ? 'Tus siguientes prioridades' : 'Para mantenerla así'}
          </h3>
          <ol className="mt-5 space-y-4">
            {result.recommendations.map((rec, i) => (
              <li key={rec} className="flex gap-4 text-[16px] leading-relaxed text-l-ink">
                <span
                  aria-hidden
                  className={cn(
                    display,
                    'grid h-8 w-8 shrink-0 place-items-center rounded-full bg-l-ocean text-sm font-bold text-l-aqua ring-1 ring-inset ring-l-teal',
                  )}
                >
                  {i + 1}
                </span>
                <span className="pt-0.5">{rec}</span>
              </li>
            ))}
          </ol>
        </section>

        <section
          aria-labelledby="readiness-passport"
          className="mt-12 rounded-[24px] bg-l-ocean p-6 ring-1 ring-inset ring-l-teal/60 sm:p-8"
        >
          <h3 id="readiness-passport" className={cn(display, 'text-2xl font-bold text-l-ink')}>
            Business Passport
          </h3>
          <p className="mt-3 max-w-xl text-[16px] leading-relaxed text-l-ink">
            Estamos construyendo una forma de organizar la identidad, documentos y evidencias
            empresariales en un solo lugar.
          </p>
          <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-l-mist">
            {PASSPORT_COPY[segment]}
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
            <a href="#acceso" className={primary}>
              Solicitar acceso anticipado
            </a>
            <Link
              href="/#plataforma"
              onClick={() => onEvent('readiness_cta_click')}
              className={quiet}
            >
              Conocer Business Passport
            </Link>
          </div>
        </section>

        <section id="acceso" aria-labelledby="readiness-access" className="mt-12 scroll-mt-28">
          <h3 id="readiness-access" className={cn(display, 'text-2xl font-bold text-l-ink')}>
            Solicita acceso anticipado
          </h3>
          <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-l-mist">
            Ya viste tu resultado. Si quieres, guarda tu diagnóstico junto con tu solicitud: así
            sabremos qué necesita tu empresa cuando abramos el acceso.
          </p>
          <div className="mt-6 rounded-[24px] bg-l-midnight p-5 ring-1 ring-inset ring-l-teal/50 sm:p-8">
            <WaitlistForm
              locale="es"
              initialValues={{ profile: waitlistProfileFor(segment, state.startupStage) }}
              hiddenFields={hiddenFields}
              copy={{
                submit: 'Solicitar Early Access',
                next: 'Al solicitar acceso anticipado, podrás recibir novedades sobre Business Passport y el desarrollo de Fondealo. El acceso no es inmediato y registrarte no es una solicitud de financiamiento.',
                successTitle: (name) =>
                  name ? `Recibimos tu solicitud, ${name}.` : 'Recibimos tu solicitud.',
                successBody:
                  'El acceso anticipado no es inmediato: te escribiremos cuando esté disponible. Registrarte no garantiza acceso, financiamiento ni presentaciones a inversionistas.',
                successBack: { href: '/', label: 'Ir al inicio de Fondealo' },
              }}
              onSubmit={() => onEvent('readiness_lead_submit')}
              onResult={(r) => onEvent(r.ok ? 'readiness_lead_success' : 'readiness_lead_error')}
            />
          </div>
        </section>

        <div className="mt-10 flex flex-wrap gap-2">
          <button type="button" onClick={() => dispatch({ type: 'back' })} className={quiet}>
            Cambiar mis respuestas
          </button>
          <button type="button" onClick={() => dispatch({ type: 'restart' })} className={quiet}>
            Empezar de nuevo
          </button>
        </div>
      </div>
    );
  }

  return null;
}

/**
 * The public diagnostic. Answers stay in this component until the visitor
 * registers; nothing is stored or sent before that.
 */
export function ReadinessCheck() {
  const [state, dispatch] = useReducer(flowReducer, INITIAL_FLOW);
  const [attribution, setAttribution] = useState<Attribution>(EMPTY_ATTRIBUTION);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const firstRender = useRef(true);

  const params = (): ReadinessEventParams => {
    const answers = completeAnswers(state);
    return {
      segment: state.segment,
      startup_stage: state.startupStage,
      band:
        state.segment && answers && state.stage === 'result'
          ? scoreAssessment(state.segment, answers).band
          : null,
      utm_source: attribution.utmSource,
      utm_medium: attribution.utmMedium,
      utm_campaign: attribution.utmCampaign,
    };
  };

  // Effects read the latest params through a ref, so they run once per screen.
  const paramsRef = useRef(params);
  paramsRef.current = params;

  useEffect(() => {
    const a = attributionFromUrl(window.location.search, window.location.pathname);
    setAttribution(a);
    track('readiness_view', {
      utm_source: a.utmSource,
      utm_medium: a.utmMedium,
      utm_campaign: a.utmCampaign,
    });
  }, []);

  // Each new screen moves focus to its heading, so keyboard and screen-reader
  // users land on the question instead of the top of the page.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus({ preventScroll: true });
    // Show the whole screen (progress included) below the sticky header.
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    rootRef.current?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
    if (state.stage === 'result') track('readiness_result_viewed', paramsRef.current());
  }, [state.stage, state.index]);

  return (
    <div ref={rootRef} className="scroll-mt-28">
      <ReadinessCheckView
        state={state}
        dispatch={dispatch}
        attribution={attribution}
        headingRef={headingRef}
        onEvent={(event) => track(event, params())}
      />
    </div>
  );
}
