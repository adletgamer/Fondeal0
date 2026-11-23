/**
 * Guard for the one-time Owner ceremony against a hosted Neon database.
 *
 * It is deliberately separate from the isolated-development guard: the running
 * Admin app never reads `ADMIN_AUTH_ENV=owner-ceremony`, so this mode can only
 * be reached by an operator running `auth:bootstrap:owners` from their own
 * shell. Every pin below must be typed explicitly; nothing is inferred.
 */
export type OwnerCeremonyTarget = {
  projectId: string;
  branchId: string;
  host: string;
  originHost: string;
};

const CONFIRMATION_PREFIX = 'crear-owners';

/**
 * The host of a public https origin with no path, query, port or credentials,
 * or null. Rejects localhost, IP addresses and dotless hosts.
 */
export function publicHttpsOriginHost(raw: string | undefined): string | null {
  if (!raw) return null;
  let origin: URL;
  try {
    origin = new URL(raw);
  } catch {
    return null;
  }
  const host = origin.hostname;
  if (
    origin.protocol !== 'https:' ||
    origin.pathname !== '/' ||
    origin.search ||
    origin.hash ||
    origin.username ||
    origin.password ||
    origin.port ||
    host === 'localhost' ||
    /^[\d.]+$/.test(host) ||
    host.includes(':') ||
    !host.includes('.')
  ) {
    return null;
  }
  return host;
}

/** The exact phrase the operator must type to run the ceremony. */
export function ceremonyConfirmationPhrase(branchId: string, originHost: string): string {
  return `${CONFIRMATION_PREFIX} ${branchId} ${originHost}`;
}

export function ownerCeremonyTarget(env: NodeJS.ProcessEnv = process.env): OwnerCeremonyTarget {
  if (env.ADMIN_AUTH_ENV !== 'owner-ceremony') {
    throw new Error('Owner ceremony requires ADMIN_AUTH_ENV=owner-ceremony');
  }
  // Never from the hosted runtime: an operator's shell only.
  if (env.VERCEL || env.CI) throw new Error('Owner ceremony cannot run in a hosted runtime');

  if (!env.DATABASE_URL || !env.DATABASE_URL_UNPOOLED) {
    throw new Error('Admin database URLs are required');
  }
  const pooled = new URL(env.DATABASE_URL);
  const direct = new URL(env.DATABASE_URL_UNPOOLED);
  if (pooled.pathname !== direct.pathname) {
    throw new Error('Admin database URLs must identify the same database');
  }

  const host = env.ADMIN_CEREMONY_NEON_HOST;
  const projectId = env.ADMIN_CEREMONY_NEON_PROJECT_ID;
  const branchId = env.ADMIN_CEREMONY_NEON_BRANCH_ID;
  if (
    !host?.startsWith('ep-') ||
    !host.endsWith('.neon.tech') ||
    !projectId ||
    !/^[a-z0-9-]{1,60}$/.test(projectId) ||
    !branchId ||
    !/^br-[a-z0-9-]{1,60}$/.test(branchId)
  ) {
    throw new Error('Owner ceremony requires the pinned Neon host, project and branch');
  }
  if (direct.hostname !== host || pooled.hostname !== host.replace('.c-', '-pooler.c-')) {
    throw new Error('Owner ceremony database does not match the pinned Neon endpoint');
  }

  const bareHost = publicHttpsOriginHost(env.ADMIN_AUTH_URL);
  if (!bareHost) {
    throw new Error('Owner ceremony requires a public https origin without path or credentials');
  }

  if (!env.ADMIN_RESEND_API_KEY || !env.ADMIN_AUTH_FROM_EMAIL) {
    throw new Error('Admin invitation delivery is not configured');
  }

  if (env.ADMIN_CEREMONY_CONFIRMATION !== ceremonyConfirmationPhrase(branchId, bareHost)) {
    throw new Error('Owner ceremony confirmation phrase is missing or does not match');
  }

  return { projectId, branchId, host, originHost: bareHost };
}
