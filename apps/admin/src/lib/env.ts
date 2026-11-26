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
 * Where KYB decisions may be written. Step 1 of ADR-0011's increments: only an
 * isolated database (local Development or the pinned Neon QA branch), never on
 * Vercel, and only with both explicit opt-ins. Production stays read-only until
 * `fondealo_admin` is granted INSERT on `KybDecision` in a separate, approved
 * change (ADR-0017).
 */
export function decisionWriterEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return (
    env.ADMIN_KYB_DECISIONS === 'record' &&
    env.ADMIN_KYB_DATA_SOURCE === 'database' &&
    ['isolated-development', 'isolated-neon-qa'].includes(env.ADMIN_AUTH_ENV ?? '') &&
    env.NODE_ENV !== 'production' &&
    !['preview', 'production'].includes(env.VERCEL_ENV ?? '') &&
    env.ADMIN_ENV !== 'production'
  );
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
