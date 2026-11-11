import type { AppLocale } from './app-copy';

/** Countries where Spanish is the usual language of business (ISO 3166-1 alpha-2). */
const SPANISH_SPEAKING = new Set([
  'AR',
  'BO',
  'CL',
  'CO',
  'CR',
  'CU',
  'DO',
  'EC',
  'ES',
  'GQ',
  'GT',
  'HN',
  'MX',
  'NI',
  'PA',
  'PE',
  'PR',
  'PY',
  'SV',
  'UY',
  'VE',
]);

/**
 * Which language to *suggest* to a visitor who has not chosen one. The country
 * comes from the host's request header (IP-derived, never stored); the browser
 * language breaks the tie when the country is unknown. Returns null when there
 * is nothing to go on. It never changes the language by itself: the visitor
 * accepts or dismisses the suggestion.
 */
export function suggestLocale(input: {
  country?: string | null;
  acceptLanguage?: string | null;
}): AppLocale | null {
  const country = input.country?.trim().toUpperCase();
  if (country && /^[A-Z]{2}$/.test(country)) return SPANISH_SPEAKING.has(country) ? 'es' : 'en';

  const first = input.acceptLanguage?.split(',')[0]?.trim().toLowerCase() ?? '';
  if (first.startsWith('es')) return 'es';
  if (/^[a-z]{2}/.test(first)) return 'en';
  return null;
}
