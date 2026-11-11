/**
 * ADR-0017: one production database. The production Admin reads the same
 * Neon database the public site writes to, through its own least-privilege
 * Postgres role, and must never boot against the preview database or as the
 * database owner. This guard runs at startup (src/instrumentation.ts) and
 * again before any real KYB read (src/lib/data.ts).
 *
 * It applies to Vercel Production only. Previews and local development keep
 * their own isolation guards (auth/invitations.ts, auth/owner-ceremony.ts).
 */

/** The only role the production Admin may connect as. */
export const ADMIN_DATABASE_ROLE = 'fondealo_admin';

/**
 * Compute endpoints of the `fondealo-preview` Neon project, the database the
 * production Admin used before ADR-0017. Refused even if the pin below is set
 * to one of them by mistake. The pin is the main control; this list only
 * catches the one error we already made.
 */
export const PREVIEW_DATABASE_ENDPOINTS = [
  'ep-frosty-king-bbse6niq',
  'ep-square-paper-bb5h6sfz',
  'ep-little-breeze-bb27indh',
] as const;

type Env = Record<string, string | undefined>;

const ALLOWED_QUERY_KEYS = new Set([
  'sslmode',
  'channel_binding',
  'connect_timeout',
  'pgbouncer',
  'connection_limit',
  'pool_timeout',
  'schema',
]);

/** A malformed percent-escape counts as "not the admin role", never as a crash. */
function safeDecode(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

const endpointId = (hostname: string) => hostname.split('.')[0]!.replace(/-pooler$/, '');

function parse(raw: string | undefined): URL | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === 'postgresql:' || url.protocol === 'postgres:' ? url : null;
  } catch {
    return null;
  }
}

/**
 * Why this environment may not serve the production Admin, or null when it
 * may (or when this is not a Vercel Production deployment). Messages never
 * include a URL, a host or a credential.
 */
export function productionDatabaseError(env: Env = process.env): string | null {
  // A Vercel deployment whose environment name is missing is not "not
  // production": it fails closed instead of skipping the guard.
  if (env.VERCEL === '1' && !env.VERCEL_ENV) return 'VERCEL_ENV is not set on this deployment';
  if (env.VERCEL_ENV !== 'production') return null;

  const pooled = parse(env.DATABASE_URL);
  const direct = parse(env.DATABASE_URL_UNPOOLED);
  if (!pooled || !direct) return 'Admin database URLs are missing or invalid';
  // Only connection-tuning keys. `host`, `options`, `user` and the like can
  // make the engine connect somewhere other than the URL's own host.
  for (const url of [pooled, direct]) {
    for (const key of url.searchParams.keys()) {
      if (!ALLOWED_QUERY_KEYS.has(key)) return 'Admin database URLs carry an unexpected parameter';
    }
  }
  if (pooled.pathname !== direct.pathname) {
    return 'Admin database URLs must identify the same database';
  }

  const pin = env.ADMIN_DATABASE_HOST;
  if (!pin || !/^ep-[a-z0-9-]+\.[a-z0-9.-]+\.neon\.tech$/.test(pin) || pin.includes('-pooler.')) {
    return 'ADMIN_DATABASE_HOST must pin the direct Neon host of the production database';
  }
  if (direct.hostname !== pin || pooled.hostname !== pin.replace('.', '-pooler.')) {
    return 'Admin database URLs do not match the pinned production host';
  }

  const blocked: readonly string[] = PREVIEW_DATABASE_ENDPOINTS;
  if ([pooled, direct].some((url) => blocked.includes(endpointId(url.hostname)))) {
    return 'The production Admin cannot run against the preview database';
  }

  if ([pooled, direct].some((url) => safeDecode(url.username) !== ADMIN_DATABASE_ROLE)) {
    return `The production Admin must connect as the ${ADMIN_DATABASE_ROLE} role`;
  }
  return null;
}

/** Throws when the production Admin is pointed at the wrong database or role. */
export function assertProductionDatabase(env: Env = process.env): void {
  const error = productionDatabaseError(env);
  if (error) throw new Error(`[admin] refusing to start: ${error} (ADR-0017)`);
}
