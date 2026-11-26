import type { AdminEnv, SeparationMode } from './kyb/types';
import { publicHttpsOriginHost } from './auth/owner-ceremony';
import { productionDatabaseError } from './database-target';

/**
 * Which environment's policy applies. Fails closed: a production deployment
 * gets the strict policy unless `ADMIN_ENV=testnet` is set explicitly. Local
 * development and Vercel preview deployments count as Testnet.
 */
export function adminEnv(): AdminEnv {
  const v = process.env.ADMIN_ENV;
  if (v === 'testnet' || v === 'production') return v;
  if (process.env.VERCEL_ENV === 'preview') return 'testnet';
  return process.env.NODE_ENV === 'production' ? 'production' : 'testnet';
}

/**
 * Maker-checker is enforced everywhere. The solo exception is limited to
 * explicit, isolated local Development with synthetic cases.
 */
export function separationMode(): SeparationMode {
  if (adminEnv() === 'production') return 'enforced';
  return process.env.ADMIN_AUTH_ENV === 'isolated-development' &&
    process.env.ADMIN_SEPARATION_OF_DUTIES === 'solo'
    ? 'solo'
    : 'enforced';
}

/**
 * Where KYB decisions may be written. Always two explicit opt-ins
 * (`ADMIN_KYB_DECISIONS=record`, `ADMIN_KYB_DATA_SOURCE=database`), then one of:
 *
 * - isolated: local Development or the pinned Neon QA branch, never on Vercel;
 * - hosted (ADR-0017): Vercel Production only, under the production policy, with
 *   no operator mode, a public https origin and the production database guard
 *   passing (pinned host, `fondealo_admin` role).
 *
 * A Vercel Preview never writes. On top of this gate, every write checks that
 * the database role really holds the grants it needs (`decisionGrantsMissing`).
 */
export function decisionWriterEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.ADMIN_KYB_DECISIONS !== 'record' || env.ADMIN_KYB_DATA_SOURCE !== 'database')
    return false;
  const isolated =
    ['isolated-development', 'isolated-neon-qa'].includes(env.ADMIN_AUTH_ENV ?? '') &&
    env.NODE_ENV !== 'production' &&
    !['preview', 'production'].includes(env.VERCEL_ENV ?? '') &&
    env.ADMIN_ENV !== 'production';
  const hosted =
    env.VERCEL_ENV === 'production' &&
    !env.ADMIN_AUTH_ENV &&
    env.ADMIN_ENV !== 'testnet' &&
    publicHttpsOriginHost(env.ADMIN_AUTH_URL) !== null &&
    productionDatabaseError(env) === null;
  return isolated || hosted;
}

export interface Capabilities {
  authenticatesStaff: boolean;
  persistsDecisions: boolean;
  queuesPassportIssuance: boolean;
}

/**
 * What the back-office really does at this point. The UI reads these so its
 * copy never promises more than the code does. Flip each as its increment ships.
 */
export function capabilities(env: NodeJS.ProcessEnv = process.env): Capabilities {
  return {
    authenticatesStaff: true,
    persistsDecisions: decisionWriterEnabled(env),
    queuesPassportIssuance: false,
  };
}
