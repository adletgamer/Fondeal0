/**
 * Early-access waitlist — shared options and copy. Isomorphic on purpose:
 * the landing form (PR 3) renders these labels and the server action
 * validates against the same values. Values are the stored enum names;
 * labels are es-PE (docs/strategy/2026-10-20-landing-refactor-plan.md §7).
 */

export const WAITLIST_PROFILES = [
  'StartupPreSeed',
  'StartupRevenue',
  'Mype',
  'Funder',
  'Other',
] as const;
export type WaitlistProfile = (typeof WAITLIST_PROFILES)[number];

export const WAITLIST_PROFILE_LABELS: Record<WaitlistProfile, string> = {
  StartupPreSeed: 'Startup que se prepara para una ronda (pre-seed o seed)',
  StartupRevenue: 'Startup con ingresos que busca financiamiento sin ceder acciones',
  Mype: 'MYPE que busca financiamiento',
  Funder: 'Soy inversionista o trabajo en un fondo, aceleradora o entidad que financia empresas',
  Other: 'Otro',
};

export const WAITLIST_COUNTRIES = [
  'Peru',
  'UnitedStates',
  'OtherCountry',
  'NotIncorporated',
] as const;
export type WaitlistCountry = (typeof WAITLIST_COUNTRIES)[number];

export const WAITLIST_COUNTRY_LABELS: Record<WaitlistCountry, string> = {
  Peru: 'Perú',
  UnitedStates: 'Estados Unidos (por ejemplo, Delaware)',
  OtherCountry: 'Otro país',
  NotIncorporated: 'Aún no está constituida',
};

/**
 * Bump whenever WAITLIST_CONSENT_TEXT changes; stored with every entry.
 * v2 (2026-11-08): adds the contact's name and the one acknowledgement email.
 * v3 (2026-11-15): drops interview invitations; covers the Business Readiness
 * Check answers and result.
 * v4 (2026-11-15): layered notice. The checkbox states the purpose and links
 * to the full notice, which opens in a dialog.
 */
export const WAITLIST_CONSENT_VERSION = 'waitlist-v4';

/**
 * What the visitor reads before consenting: the information Ley 29733 (art. 18)
 * asks for, in short blocks. The notice and the checkbox statement together
 * are the consent text that WAITLIST_CONSENT_VERSION identifies.
 *
 * PENDING LEGAL REVIEW before public launch (docs/legal/2026-11-15-waitlist-
 * consent-review.md): the controller's legal name and address and the
 * retention period still need counsel and the Owner's confirmation.
 */
export interface ConsentNoticeItem {
  term: string;
  detail: string;
}

export const WAITLIST_CONSENT_NOTICE: readonly ConsentNoticeItem[] = [
  {
    term: 'Quién trata tus datos',
    detail: 'Fondealo, el equipo que construye Business Passport.',
  },
  {
    term: 'Qué guardamos',
    detail:
      'Tu nombre, correo, perfil, país de constitución y, si lo indicas, el nombre de tu empresa. Si hiciste el diagnóstico, tus seis respuestas y su resultado. Si llegaste desde una campaña, su nombre. Nunca documentos, RUC, DNI ni datos bancarios.',
  },
  {
    term: 'Para qué',
    detail:
      'Confirmar tu registro con un correo de bienvenida, enviarte novedades sobre Business Passport y el acceso anticipado, y entender qué necesitan las empresas que se registran. No es una solicitud de financiamiento ni una verificación.',
  },
  {
    term: 'Quién más los procesa',
    detail:
      'Los proveedores que alojan el sitio y la base de datos (Vercel y Neon) y envían los correos (Resend), con servidores en Estados Unidos. No vendemos tus datos ni los compartimos con inversionistas.',
  },
  {
    term: 'Cuánto tiempo',
    detail:
      'Mientras dure el acceso anticipado o hasta que pidas borrarlos, lo que ocurra primero.',
  },
  {
    term: 'Tus derechos',
    detail:
      'Puedes pedir acceso, corrección o eliminación de tus datos, o retirar tu consentimiento, respondiendo a cualquiera de nuestros correos. También puedes acudir a la Autoridad Nacional de Protección de Datos Personales.',
  },
];

/** First layer: the statement next to the required checkbox. */
export const WAITLIST_CONSENT_TEXT =
  'Acepto que Fondealo use mis datos para registrarme y enviarme novedades del acceso anticipado.';

/** Second layer: opens WAITLIST_CONSENT_NOTICE in a dialog. */
export const WAITLIST_CONSENT_LINK = 'Cómo usamos tus datos';

/** Shown in the dialog: what happens without consent. */
export const WAITLIST_CONSENT_REQUIRED_NOTE =
  'Sin tu consentimiento no podemos registrarte. Puedes retirarlo cuando quieras.';

export const WAITLIST_DISCLAIMER =
  'Unirte a la lista no es una solicitud de financiamiento. Fondealo no presta, no invierte ni intermedia inversiones.';

/** Honeypot field name: real people never see or fill it. */
export const WAITLIST_HONEYPOT_FIELD = 'website';

export type WaitlistField =
  'fullName' | 'email' | 'profile' | 'country' | 'companyName' | 'consent' | 'readiness';

/** Limits for the contact's name (a person, not the company). */
export const FULL_NAME_MIN = 2;
export const FULL_NAME_MAX = 100;

/**
 * Normalizes a person's name without anglicizing it: Unicode NFC, trimmed,
 * inner whitespace collapsed. Accents, ñ, apostrophes, hyphens and dots stay.
 * Returns null when it is not a plausible name (no letter, digits, symbols,
 * control characters, URLs or out of bounds).
 */
export function normalizeFullName(raw: string): string | null {
  const name = raw.normalize('NFC').replace(/\s+/gu, ' ').trim();
  if (name.length < FULL_NAME_MIN || name.length > FULL_NAME_MAX) return null;
  if (!/^[\p{L}\p{M}][\p{L}\p{M}'’.\- ]*$/u.test(name)) return null;
  return name;
}

/** First word of a stored name, for greetings. Never invents one. */
export function firstName(fullName: string | null | undefined): string | null {
  const first = fullName?.trim().split(' ')[0];
  return first ? first : null;
}

export type WaitlistLocale = 'es' | 'en';

export const WAITLIST_PROFILE_LABELS_EN: Record<WaitlistProfile, string> = {
  StartupPreSeed: 'Startup preparing a round (pre-seed or seed)',
  StartupRevenue: 'Revenue-stage startup seeking financing without giving up equity',
  Mype: 'Small business looking for financing',
  Funder: 'I am an investor or work at a fund, accelerator or company that finances businesses',
  Other: 'Other',
};

export const WAITLIST_COUNTRY_LABELS_EN: Record<WaitlistCountry, string> = {
  Peru: 'Peru',
  UnitedStates: 'United States (for example, Delaware)',
  OtherCountry: 'Another country',
  NotIncorporated: 'Not incorporated yet',
};

/** English consent copy is a different text, so it carries its own version. */
export const WAITLIST_CONSENT_NOTICE_EN: readonly ConsentNoticeItem[] = [
  {
    term: 'Who processes your data',
    detail: 'Fondealo, the team building Business Passport.',
  },
  {
    term: 'What we store',
    detail:
      'Your name, email, profile, country of incorporation and, if you provide it, your company’s name. If you took the diagnostic, your six answers and the result. If you came from a campaign, its name. Never documents, tax IDs, national IDs or bank details.',
  },
  {
    term: 'What for',
    detail:
      'To confirm your registration with a welcome email, send you news about Business Passport and early access, and understand what registering businesses need. It is not a financing application or a verification.',
  },
  {
    term: 'Who else processes it',
    detail:
      'The providers that host the site and the database (Vercel and Neon) and send our emails (Resend), with servers in the United States. We do not sell your data or share it with investors.',
  },
  {
    term: 'How long',
    detail:
      'For as long as early access lasts, or until you ask us to delete it, whichever comes first.',
  },
  {
    term: 'Your rights',
    detail:
      'You can ask for access, correction or deletion of your data, or withdraw your consent, by replying to any of our emails. You can also contact Peru’s National Personal Data Protection Authority.',
  },
];

export const WAITLIST_CONSENT_TEXT_EN =
  'I agree that Fondealo may use my data to register me and send me early-access news.';

export const WAITLIST_CONSENT_LINK_EN = 'How we use your data';

export const WAITLIST_CONSENT_REQUIRED_NOTE_EN =
  'Without your consent we cannot register you. You can withdraw it at any time.';

export const WAITLIST_DISCLAIMER_EN =
  'Joining the list is not a financing application. Fondealo does not lend, invest or intermediate investments.';

export const waitlistConsentVersion = (locale: WaitlistLocale) =>
  locale === 'en' ? `${WAITLIST_CONSENT_VERSION}-en` : WAITLIST_CONSENT_VERSION;

/** Server messages by key, so the action answers in the visitor's language. */
export type WaitlistMessageKey =
  | 'fullName.required'
  | 'fullName.invalid'
  | 'email.required'
  | 'email.long'
  | 'email.invalid'
  | 'profile'
  | 'country'
  | 'companyName.long'
  | 'consent'
  | 'readiness'
  | 'summary'
  | 'rateLimited'
  | 'unavailable';

export const WAITLIST_MESSAGES: Record<WaitlistLocale, Record<WaitlistMessageKey, string>> = {
  es: {
    'fullName.required': 'Escribe tu nombre.',
    'fullName.invalid':
      'Revisa tu nombre: usa entre 2 y 100 caracteres, solo letras, espacios, apóstrofos, puntos o guiones.',
    'email.required': 'Escribe tu correo.',
    'email.long': 'Revisa tu correo. Parece demasiado largo.',
    'email.invalid': 'Revisa tu correo. Parece que le falta algo, por ejemplo la @.',
    profile: 'Elige la opción que mejor te describe.',
    country: 'Elige dónde está constituida tu empresa.',
    'companyName.long': 'Usa como máximo 120 caracteres.',
    consent: 'Para unirte, marca la casilla de consentimiento.',
    readiness:
      'No pudimos leer las respuestas de tu diagnóstico. Vuelve a hacerlo e inténtalo de nuevo.',
    summary: 'Revisa los campos marcados.',
    rateLimited: 'Recibimos varios intentos seguidos. Espera unos minutos e inténtalo otra vez.',
    unavailable: 'No pudimos guardar tus datos. Revisa tu conexión e inténtalo de nuevo.',
  },
  en: {
    'fullName.required': 'Enter your name.',
    'fullName.invalid':
      'Check your name: use 2 to 100 characters, only letters, spaces, apostrophes, dots or hyphens.',
    'email.required': 'Enter your email.',
    'email.long': 'Check your email. It looks too long.',
    'email.invalid': 'Check your email. It seems to be missing something, such as the @.',
    profile: 'Choose the option that describes you best.',
    country: 'Choose where your company is incorporated.',
    'companyName.long': 'Use 120 characters at most.',
    consent: 'To join, tick the consent box.',
    readiness: 'We could not read your diagnostic answers. Take it again and retry.',
    summary: 'Check the highlighted fields.',
    rateLimited: 'We received several attempts in a row. Wait a few minutes and try again.',
    unavailable: 'We could not save your details. Check your connection and try again.',
  },
};
