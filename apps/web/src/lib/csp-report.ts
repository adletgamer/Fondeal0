/** What we keep from a browser CSP violation report. */
export type CspReportSummary = {
  directive: string;
  blocked: string;
  page: string;
  disposition: string;
};

const MAX_REPORTS = 5;

/** Origin and path only: query strings and fragments can carry tokens. */
function stripUrl(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0) return '';
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:' && url.protocol !== 'wss:') {
      return url.protocol;
    }
    return `${url.origin}${url.pathname}`.slice(0, 200);
  } catch {
    // Keywords such as "inline", "eval" or "data".
    return value.replace(/[^a-z-]/gi, '').slice(0, 40);
  }
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.replace(/[^\w' :./*-]/g, '').slice(0, 80) : '';
}

function summarize(body: Record<string, unknown>): CspReportSummary | null {
  const directive = text(
    body['effective-directive'] ?? body.effectiveDirective ?? body['violated-directive'],
  );
  if (!directive) return null;
  return {
    directive,
    blocked: stripUrl(body['blocked-uri'] ?? body.blockedURL),
    page: stripUrl(body['document-uri'] ?? body.documentURL),
    disposition: text(body.disposition),
  };
}

/**
 * Accepts both report formats: `report-uri` (`{"csp-report": {...}}`) and the
 * Reporting API (`[{ "type": "csp-violation", "body": {...} }]`). Anything
 * else yields no reports.
 */
export function summarizeCspReports(raw: string): CspReportSummary[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  let bodies: unknown[] = [];
  if (Array.isArray(parsed)) {
    bodies = parsed
      .filter(
        (r) => r && typeof r === 'object' && (r as { type?: unknown }).type === 'csp-violation',
      )
      .map((r) => (r as { body?: unknown }).body);
  } else if (parsed && typeof parsed === 'object') {
    bodies = [(parsed as Record<string, unknown>)['csp-report']];
  }
  return bodies
    .slice(0, MAX_REPORTS)
    .filter((b): b is Record<string, unknown> => Boolean(b) && typeof b === 'object')
    .map(summarize)
    .filter((r): r is CspReportSummary => r !== null);
}
