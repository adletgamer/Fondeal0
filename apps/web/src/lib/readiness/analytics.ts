/**
 * Provider-agnostic events for the readiness diagnostic. The site has no
 * analytics provider today, so events go to registered sinks only; none is
 * registered in production. When one is added (for example GA4), it plugs in
 * through `addAnalyticsSink`, behind the consent controls the privacy review
 * asks for.
 *
 * Only whitelisted, categorical parameters ever leave this module: never a
 * name, an email, an answer or free text.
 */

export const READINESS_EVENTS = [
  'readiness_view',
  'readiness_started',
  'readiness_completed',
  'readiness_result_viewed',
  'readiness_lead_submit',
  'readiness_lead_success',
  'readiness_lead_error',
  'readiness_cta_click',
] as const;
export type ReadinessEvent = (typeof READINESS_EVENTS)[number];

export interface ReadinessEventParams {
  segment?: string | null;
  startup_stage?: string | null;
  band?: string | null;
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
}

const ALLOWED = [
  'segment',
  'startup_stage',
  'band',
  'utm_source',
  'utm_medium',
  'utm_campaign',
] as const;

/** Short codes only; anything that could be personal data is dropped. */
const SAFE = /^[A-Za-z0-9._\-+:/ ]{1,100}$/;

export type AnalyticsSink = (event: ReadinessEvent, params: Record<string, string>) => void;

const sinks = new Set<AnalyticsSink>();

export function addAnalyticsSink(sink: AnalyticsSink): () => void {
  sinks.add(sink);
  return () => sinks.delete(sink);
}

export function sanitizeParams(params: ReadinessEventParams = {}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of ALLOWED) {
    const v = params[key];
    if (typeof v === 'string' && SAFE.test(v) && !v.includes('@')) out[key] = v;
  }
  return out;
}

export function track(event: ReadinessEvent, params?: ReadinessEventParams): void {
  const clean = sanitizeParams(params);
  for (const sink of sinks) {
    try {
      sink(event, clean);
    } catch {
      // A broken sink never breaks the diagnostic.
    }
  }
}
