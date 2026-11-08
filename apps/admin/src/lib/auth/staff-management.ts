import { assertIsolatedAdminDatabase } from './invitations';
import { publicHttpsOriginHost } from './owner-ceremony';

/**
 * Where staff may be invited and their access changed.
 *
 * - `isolated`: local PostgreSQL or a pinned Neon QA branch (unchanged).
 * - `hosted`: the live panel, only when all of these hold: the deployment is
 *   Vercel Production, `ADMIN_STAFF_MANAGEMENT=hosted` is set explicitly, no
 *   operator mode (`ADMIN_AUTH_ENV`) is set, `ADMIN_AUTH_URL` is a public https
 *   origin and both database URLs name the same database. Previews never
 *   qualify.
 *
 * Every action still requires an Owner/Admin with a verified second factor, a
 * session younger than ten minutes, rate limits and an audit record; Owners
 * cannot be edited and nobody changes their own person's access.
 */
export type StaffManagementMode = 'isolated' | 'hosted';

export function staffManagementMode(env: NodeJS.ProcessEnv = process.env): StaffManagementMode {
  if (env.ADMIN_STAFF_MANAGEMENT !== 'hosted') {
    assertIsolatedAdminDatabase();
    return 'isolated';
  }
  if (env.VERCEL_ENV !== 'production') {
    throw new Error('Hosted staff management runs only on Vercel Production');
  }
  if (env.ADMIN_AUTH_ENV) {
    throw new Error('Hosted staff management cannot run in an operator mode');
  }
  if (!publicHttpsOriginHost(env.ADMIN_AUTH_URL)) {
    throw new Error('Hosted staff management requires a public https origin');
  }
  if (!env.DATABASE_URL || !env.DATABASE_URL_UNPOOLED) {
    throw new Error('Admin database URLs are required');
  }
  if (new URL(env.DATABASE_URL).pathname !== new URL(env.DATABASE_URL_UNPOOLED).pathname) {
    throw new Error('Admin database URLs must identify the same database');
  }
  return 'hosted';
}

/** Invitations additionally need configured mail delivery. */
export function staffInvitationMode(env: NodeJS.ProcessEnv = process.env): StaffManagementMode {
  const mode = staffManagementMode(env);
  if (!env.ADMIN_RESEND_API_KEY || !env.ADMIN_AUTH_FROM_EMAIL) {
    throw new Error('Admin invitation delivery is not configured');
  }
  if (mode === 'isolated') {
    // Isolated invitations keep their local-origin requirement.
    const origin = env.ADMIN_AUTH_URL ? new URL(env.ADMIN_AUTH_URL).hostname : '';
    if (origin !== 'localhost') throw new Error('Admin operation requires a local origin');
  }
  return mode;
}

/** For the page: whether the controls should be shown. Never throws. */
export function staffManagementAvailable(env: NodeJS.ProcessEnv = process.env): {
  manage: boolean;
  invite: boolean;
} {
  const ok = (fn: () => unknown) => {
    try {
      fn();
      return true;
    } catch {
      return false;
    }
  };
  return { manage: ok(() => staffManagementMode(env)), invite: ok(() => staffInvitationMode(env)) };
}
