'use client';

import Link from 'next/link';
import { useActionState, useEffect, useRef, useState } from 'react';
import { Button, Field, SelectField } from '@fondealo/ui';
import { joinWaitlist, type WaitlistResult } from '@/lib/actions/waitlist';
import {
  WAITLIST_CONSENT_NOTICE,
  WAITLIST_CONSENT_NOTICE_EN,
  WAITLIST_CONSENT_REQUIRED_NOTE,
  WAITLIST_CONSENT_REQUIRED_NOTE_EN,
  WAITLIST_CONSENT_TEXT,
  WAITLIST_CONSENT_TEXT_EN,
  WAITLIST_COUNTRIES,
  WAITLIST_COUNTRY_LABELS,
  WAITLIST_COUNTRY_LABELS_EN,
  WAITLIST_DISCLAIMER,
  WAITLIST_DISCLAIMER_EN,
  WAITLIST_HONEYPOT_FIELD,
  FULL_NAME_MAX,
  WAITLIST_PROFILES,
  WAITLIST_PROFILE_LABELS,
  WAITLIST_PROFILE_LABELS_EN,
  type WaitlistField,
  type WaitlistLocale,
} from '@/lib/waitlist';

const FIELD_ID: Record<WaitlistField, string> = {
  fullName: 'waitlist-name',
  email: 'waitlist-email',
  profile: 'waitlist-profile',
  country: 'waitlist-country',
  companyName: 'waitlist-company',
  consent: 'waitlist-consent',
  readiness: 'waitlist-readiness',
};

const COPY = {
  es: {
    labels: {
      fullName: '¿Cómo te llamas?',
      email: 'Correo',
      profile: '¿Qué te describe mejor?',
      country: '¿Dónde está constituida tu empresa?',
      companyName: 'Nombre de tu empresa o startup',
      consent: 'Consentimiento',
      readiness: 'Diagnóstico',
    },
    required: 'obligatorio',
    optional: 'opcional',
    nameHint: 'Tu nombre, no el de tu empresa.',
    emailHint: 'Te enviaremos un correo de bienvenida y novedades del acceso anticipado.',
    next: 'Al unirte recibirás un correo de bienvenida del equipo fundador. Unirte no da acceso inmediato ni es una solicitud de financiamiento.',
    choose: 'Elige una opción…',
    honeypot: 'No completes este campo',
    submit: 'Unirme a la lista de espera',
    sending: 'Enviando…',
    successTitle: (name: string) =>
      name ? `¡Gracias por sumarte, ${name}!` : '¡Gracias por sumarte!',
    successBody:
      'Ya recibimos tu registro. Estamos construyendo Fondealo con una comunidad de personas que creen que crear confianza entre empresas debería ser más sencillo.',
    successEmail:
      'Si tu registro es nuevo, te enviaremos un mensaje de bienvenida. Revisa también la carpeta de promociones o spam.',
    successThanks: 'Gracias por acompañarnos desde el comienzo.',
    successSignature: '— Equipo fundador de Fondealo',
    successBack: 'Volver al inicio',
    profiles: WAITLIST_PROFILE_LABELS,
    countries: WAITLIST_COUNTRY_LABELS,
    consentText: WAITLIST_CONSENT_TEXT,
    consentNotice: WAITLIST_CONSENT_NOTICE,
    consentRequired: WAITLIST_CONSENT_REQUIRED_NOTE,
    consentTitle: 'Antes de enviar, revisa cómo usaremos tus datos',
    privacyHref: '/privacidad',
    privacyLink: 'Leer la política de privacidad completa (se abre en otra pestaña)',
    disclaimer: WAITLIST_DISCLAIMER,
  },
  en: {
    labels: {
      fullName: 'What is your name?',
      email: 'Email',
      profile: 'What describes you best?',
      country: 'Where is your company incorporated?',
      companyName: 'Company or startup name',
      consent: 'Consent',
      readiness: 'Diagnostic',
    },
    required: 'required',
    optional: 'optional',
    nameHint: 'Your own name, not your company’s.',
    emailHint: 'We will send you a welcome email and early-access updates.',
    next: 'After joining you will get a welcome email from the founding team. Joining does not grant immediate access and is not a financing application.',
    choose: 'Choose an option…',
    honeypot: 'Leave this field empty',
    submit: 'Join the waitlist',
    sending: 'Sending…',
    successTitle: (name: string) =>
      name ? `Thank you for joining, ${name}!` : 'Thank you for joining!',
    successBody:
      'We have received your registration. We are building Fondealo with a community of people who believe building trust between businesses should be simpler.',
    successEmail:
      'If your registration is new, we will send you a welcome message. Please also check your promotions or spam folder.',
    successThanks: 'Thank you for being with us from the start.',
    successSignature: '— The Fondealo founding team',
    successBack: 'Back to top',
    profiles: WAITLIST_PROFILE_LABELS_EN,
    countries: WAITLIST_COUNTRY_LABELS_EN,
    consentText: WAITLIST_CONSENT_TEXT_EN,
    consentNotice: WAITLIST_CONSENT_NOTICE_EN,
    consentRequired: WAITLIST_CONSENT_REQUIRED_NOTE_EN,
    consentTitle: 'Before you submit, see how we will use your data',
    privacyHref: '/en/privacy',
    privacyLink: 'Read the full privacy policy (opens in a new tab)',
    disclaimer: WAITLIST_DISCLAIMER_EN,
  },
} as const;

export interface WaitlistValues {
  fullName: string;
  email: string;
  profile: string;
  country: string;
  companyName: string;
  consent: boolean;
}

const EMPTY: WaitlistValues = {
  fullName: '',
  email: '',
  profile: '',
  country: '',
  companyName: '',
  consent: false,
};

/** Copy a host page can replace; everything else stays shared. */
export interface WaitlistCopyOverrides {
  submit?: string;
  next?: string;
  successTitle?: (name: string) => string;
  successBody?: string;
  successBack?: { href: string; label: string };
}

const control = '[&_input]:h-12 [&_select]:h-12';

/**
 * Pure view of the form, so every state (empty, errors, success) can be
 * rendered and tested without running the action.
 */
export function WaitlistFormView({
  locale = 'es',
  result,
  pending,
  values,
  onChange,
  formAction,
  hiddenFields,
  copy,
  onSubmit,
}: {
  locale?: WaitlistLocale;
  result: WaitlistResult | null;
  pending: boolean;
  values: WaitlistValues;
  onChange: (patch: Partial<WaitlistValues>) => void;
  formAction?: (formData: FormData) => void;
  /** Extra name/value pairs posted with the form (e.g. the diagnostic). */
  hiddenFields?: Record<string, string>;
  copy?: WaitlistCopyOverrides;
  onSubmit?: () => void;
}) {
  const t = COPY[locale];
  const submitLabel = copy?.submit ?? t.submit;
  const nextNote = copy?.next ?? t.next;
  const back = copy?.successBack ?? { href: '/', label: t.successBack };
  const summaryRef = useRef<HTMLDivElement>(null);
  const successRef = useRef<HTMLHeadingElement>(null);
  const fieldErrors = result && !result.ok ? (result.fieldErrors ?? {}) : {};

  // Move focus to whatever the submit produced: the error summary or the success heading.
  useEffect(() => {
    if (!result) return;
    if (result.ok) successRef.current?.focus();
    else summaryRef.current?.focus();
  }, [result]);

  if (result?.ok) {
    return (
      <div role="status" aria-live="polite" className="py-6 text-center sm:py-8">
        <span
          aria-hidden
          className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-brand-soft text-brand-text motion-safe:animate-[pulse_1.2s_ease-out_1]"
        >
          <svg viewBox="0 0 16 16" width="26" height="26" fill="none">
            <path
              d="m3.5 8.5 3 3 6-7"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
        <h3
          ref={successRef}
          tabIndex={-1}
          className="mt-5 text-balance text-2xl font-semibold tracking-tight text-ink focus:outline-none"
        >
          {(copy?.successTitle ?? t.successTitle)(result.name)}
        </h3>
        <div className="mx-auto mt-4 max-w-md space-y-3 text-base leading-relaxed text-ink-muted">
          <p>{copy?.successBody ?? t.successBody}</p>
          <p>{t.successEmail}</p>
          <p className="text-ink">{t.successThanks}</p>
        </div>
        <p className="mt-5 text-sm font-medium text-ink">{t.successSignature}</p>
        <Link
          href={back.href}
          className="mt-6 inline-flex min-h-11 items-center text-sm font-medium text-brand-text underline underline-offset-4"
        >
          {back.label}
        </Link>
      </div>
    );
  }

  const errorEntries = Object.entries(fieldErrors) as [WaitlistField, string][];
  const req = (label: string) => `${label} (${t.required})`;

  return (
    <form
      action={formAction}
      onSubmit={onSubmit}
      noValidate
      className="space-y-5"
      aria-describedby="waitlist-note"
    >
      <input type="hidden" name="locale" value={locale} />
      {Object.entries(hiddenFields ?? {}).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {result && !result.ok ? (
        <div
          ref={summaryRef}
          tabIndex={-1}
          role="alert"
          className="rounded-lg border border-danger-text/50 bg-danger-soft p-4 text-sm text-danger-text focus:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
        >
          <p className="font-semibold">{result.error}</p>
          {errorEntries.length ? (
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {errorEntries.map(([field, message]) => (
                <li key={field}>
                  {field === 'readiness' ? (
                    <span id={FIELD_ID.readiness}>{message}</span>
                  ) : (
                    <a href={`#${FIELD_ID[field]}`} className="underline">
                      {t.labels[field]}: {message}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <Field
        id={FIELD_ID.fullName}
        name="fullName"
        label={req(t.labels.fullName)}
        autoComplete="name"
        autoCapitalize="words"
        spellCheck={false}
        required
        aria-required
        maxLength={FULL_NAME_MAX}
        value={values.fullName}
        onChange={(e) => onChange({ fullName: e.target.value })}
        error={fieldErrors.fullName}
        hint={t.nameHint}
        className={control}
      />

      <Field
        id={FIELD_ID.email}
        name="email"
        type="email"
        label={req(t.labels.email)}
        autoComplete="email"
        inputMode="email"
        maxLength={254}
        required
        aria-required
        value={values.email}
        onChange={(e) => onChange({ email: e.target.value })}
        error={fieldErrors.email}
        hint={t.emailHint}
        className={control}
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField
          id={FIELD_ID.profile}
          name="profile"
          label={req(t.labels.profile)}
          required
          aria-required
          value={values.profile}
          onChange={(e) => onChange({ profile: e.target.value })}
          error={fieldErrors.profile}
          className={control}
        >
          <option value="">{t.choose}</option>
          {WAITLIST_PROFILES.map((p) => (
            <option key={p} value={p}>
              {t.profiles[p]}
            </option>
          ))}
        </SelectField>

        <SelectField
          id={FIELD_ID.country}
          name="country"
          label={req(t.labels.country)}
          required
          aria-required
          value={values.country}
          onChange={(e) => onChange({ country: e.target.value })}
          error={fieldErrors.country}
          className={control}
        >
          <option value="">{t.choose}</option>
          {WAITLIST_COUNTRIES.map((c) => (
            <option key={c} value={c}>
              {t.countries[c]}
            </option>
          ))}
        </SelectField>
      </div>

      <Field
        id={FIELD_ID.companyName}
        name="companyName"
        label={`${t.labels.companyName} (${t.optional})`}
        autoComplete="organization"
        maxLength={120}
        value={values.companyName}
        onChange={(e) => onChange({ companyName: e.target.value })}
        error={fieldErrors.companyName}
        className={control}
      />

      {/* Honeypot: hidden from people and assistive tech; bots fill it. */}
      <div aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden">
        <label>
          {t.honeypot}
          <input type="text" name={WAITLIST_HONEYPOT_FIELD} tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      {/* Consent: the notice is read first, then the statement is ticked. */}
      <section
        aria-labelledby="waitlist-consent-title"
        className="overflow-hidden rounded-2xl ring-1 ring-inset ring-line-strong"
      >
        <div className="bg-surface-200/70 p-4 sm:p-5">
          <p id="waitlist-consent-title" className="text-base font-semibold text-ink">
            {t.consentTitle}
          </p>
          <dl id="waitlist-consent-notice" className="mt-4 space-y-3 text-sm">
            {t.consentNotice.map((item) => (
              <div key={item.term}>
                <dt className="font-medium text-ink">{item.term}</dt>
                <dd className="mt-0.5 leading-relaxed text-ink-muted">{item.detail}</dd>
              </div>
            ))}
          </dl>
          <a
            href={t.privacyHref}
            target="_blank"
            rel="noopener"
            className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-brand-text underline underline-offset-4"
          >
            {t.privacyLink}
          </a>
        </div>
        <div className="border-t border-line-strong p-4 sm:p-5">
          <label
            htmlFor={FIELD_ID.consent}
            className="flex min-h-11 cursor-pointer items-start gap-3 text-[15px] font-medium text-ink"
          >
            <input
              id={FIELD_ID.consent}
              type="checkbox"
              name="consent"
              required
              aria-required
              aria-invalid={fieldErrors.consent ? true : undefined}
              aria-describedby={
                fieldErrors.consent
                  ? 'waitlist-consent-notice waitlist-consent-error'
                  : 'waitlist-consent-notice'
              }
              checked={values.consent}
              onChange={(e) => onChange({ consent: e.target.checked })}
              className="mt-0.5 h-5 w-5 shrink-0 accent-brand-fill"
            />
            <span>
              {t.consentText} <span className="font-normal text-ink-muted">({t.required})</span>
            </span>
          </label>
          {fieldErrors.consent ? (
            <p id="waitlist-consent-error" className="mt-1 pl-8 text-sm text-danger-text">
              {fieldErrors.consent}
            </p>
          ) : null}
          <p className="mt-1 pl-8 text-sm text-ink-muted">{t.consentRequired}</p>
        </div>
      </section>

      <p className="text-sm text-ink-muted">{nextNote}</p>
      <Button
        type="submit"
        size="lg"
        loading={pending}
        disabled={pending}
        className="h-[52px] w-full"
      >
        {pending ? t.sending : submitLabel}
      </Button>
      <p id="waitlist-note" className="text-sm text-ink-muted">
        {t.disclaimer}
      </p>
    </form>
  );
}

/**
 * The site's early-access conversion: the landing and the readiness
 * diagnostic share it. Values survive an error response.
 */
export function WaitlistForm({
  locale = 'es',
  initialValues,
  hiddenFields,
  copy,
  onSubmit,
  onResult,
}: {
  locale?: WaitlistLocale;
  initialValues?: Partial<WaitlistValues>;
  hiddenFields?: Record<string, string>;
  copy?: WaitlistCopyOverrides;
  onSubmit?: () => void;
  onResult?: (result: WaitlistResult) => void;
}) {
  const [result, formAction, pending] = useActionState(joinWaitlist, null);
  const [values, setValues] = useState<WaitlistValues>({ ...EMPTY, ...initialValues });
  // Only a new server answer notifies the host; the latest callback is read
  // from a ref so a re-rendered parent does not re-fire it.
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;
  useEffect(() => {
    if (result) onResultRef.current?.(result);
  }, [result]);
  return (
    <WaitlistFormView
      locale={locale}
      result={result}
      pending={pending}
      values={values}
      onChange={(patch) => setValues((v) => ({ ...v, ...patch }))}
      formAction={formAction}
      hiddenFields={hiddenFields}
      copy={copy}
      onSubmit={onSubmit}
    />
  );
}
