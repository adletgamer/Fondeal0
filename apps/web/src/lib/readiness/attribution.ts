/**
 * Campaign attribution for the readiness diagnostic. Isomorphic: the browser
 * reads the landing URL, the server runs `cleanAttribution` again on whatever
 * it receives. Values are campaign labels, never personal data.
 */

export const UTM_KEYS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
] as const;
export type UtmKey = (typeof UTM_KEYS)[number];

export interface Attribution {
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmContent: string | null;
  utmTerm: string | null;
  landingPath: string | null;
}

const FIELD: Record<UtmKey, keyof Attribution> = {
  utm_source: 'utmSource',
  utm_medium: 'utmMedium',
  utm_campaign: 'utmCampaign',
  utm_content: 'utmContent',
  utm_term: 'utmTerm',
};

export const UTM_MAX = 100;
export const PATH_MAX = 200;

/**
 * A campaign label: letters, digits, spaces and `. _ - + : /`. Anything else
 * (an email, HTML, control characters) is dropped rather than repaired.
 */
const LABEL = /^[\p{L}\p{N} ._\-+:/]+$/u;

export function cleanUtm(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const v = value.normalize('NFC').trim();
  if (!v || v.length > UTM_MAX || !LABEL.test(v) || v.includes('@')) return null;
  return v;
}

/** Path only: no query, no fragment, no host. */
export function cleanPath(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const v = value.trim();
  if (!v.startsWith('/') || v.startsWith('//') || v.length > PATH_MAX) return null;
  if (!/^\/[A-Za-z0-9/_\-.]*$/.test(v)) return null;
  return v;
}

export function attributionFromUrl(search: string, pathname: string): Attribution {
  const params = new URLSearchParams(search);
  const out = { landingPath: cleanPath(pathname) } as Attribution;
  for (const key of UTM_KEYS) out[FIELD[key]] = cleanUtm(params.get(key));
  return out;
}

export function cleanAttribution(raw: Partial<Record<keyof Attribution, unknown>>): Attribution {
  return {
    utmSource: cleanUtm(raw.utmSource),
    utmMedium: cleanUtm(raw.utmMedium),
    utmCampaign: cleanUtm(raw.utmCampaign),
    utmContent: cleanUtm(raw.utmContent),
    utmTerm: cleanUtm(raw.utmTerm),
    landingPath: cleanPath(raw.landingPath),
  };
}
