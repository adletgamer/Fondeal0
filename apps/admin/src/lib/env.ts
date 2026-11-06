import type { AdminEnv, SeparationMode } from './kyb/types';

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
 * What the back-office really does at this point. The UI reads these so its
 * copy never promises more than the code does. Flip each as its increment ships.
 */
export const CAPABILITIES = {
  authenticatesStaff: true,
  persistsDecisions: false,
  queuesPassportIssuance: false,
} as const;
