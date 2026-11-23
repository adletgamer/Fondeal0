/**
 * Same-origin guard for state-changing requests to pages (Server Actions and
 * plain form posts). Next.js already refuses a Server Action whose `Origin`
 * differs from the host, but it does so by throwing, which surfaces as a 500.
 * The mutation is blocked either way; this guard answers 403 first so the
 * rejection is explicit and cannot be confused with a server fault.
 *
 * `/api/*` is excluded on purpose: Better Auth and `/api/admin-activation`
 * validate their own origin, and `/api/internal/*` uses its own credential.
 */
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function isCrossOriginMutation(input: {
  method: string;
  pathname: string;
  origin: string | null;
  host: string | null;
  forwardedHost: string | null;
}): boolean {
  if (SAFE_METHODS.has(input.method.toUpperCase())) return false;
  if (input.pathname.startsWith('/api/')) return false;
  // Browsers always send Origin on cross-site POSTs. An absent header is a
  // non-browser client, which carries no ambient cookie to abuse.
  if (input.origin === null) return false;
  if (input.origin === 'null') return true;
  let originHost: string;
  try {
    originHost = new URL(input.origin).host;
  } catch {
    return true;
  }
  // Behind Vercel the public host arrives in `x-forwarded-host`; Next compares
  // against it first, so do the same. Only the first value counts.
  const expected = (input.forwardedHost?.split(',')[0] ?? input.host ?? '').trim().toLowerCase();
  if (!expected) return true;
  return originHost.toLowerCase() !== expected;
}
