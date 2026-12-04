import { getNetworkConfig } from '@fondealo/sdk/config';
import { isAccountAddress, PassportClient } from '@fondealo/sdk/passport';
import {
  credentialState,
  type CredentialState,
  type OnchainCredential,
  type Passport,
} from '@fondealo/types';

/** The credential kind the admin console issues after a KYB approval. */
export const KYB_CREDENTIAL_KIND = 'KYB';

export type PassportVerification =
  | { status: 'invalid-address' }
  | { status: 'not-configured' }
  | { status: 'unavailable'; contractId: string; network: string }
  | { status: 'no-passport'; contractId: string; network: string }
  | {
      status: 'found';
      contractId: string;
      network: string;
      passport: Passport;
      credential: OnchainCredential | null;
      credentialState: CredentialState;
      /** Unix seconds when the chain was read. */
      checkedAt: number;
    };

/**
 * Public, chain-only verification of a Business Passport and its KYB
 * credential. Unlike the owner's view, it never falls back to the database or
 * to demo data: whatever it shows was read from the contract just now.
 */
export async function verifyPassport(address: string): Promise<PassportVerification> {
  if (!isAccountAddress(address)) return { status: 'invalid-address' };
  const config = getNetworkConfig();
  const contractId = config.passportContractId;
  if (!contractId) return { status: 'not-configured' };
  const network = config.network;
  try {
    const client = new PassportClient(contractId);
    const passport = await client.get(address);
    if (!passport) return { status: 'no-passport', contractId, network };
    const credential = await client.readCredential(address, KYB_CREDENTIAL_KIND);
    const checkedAt = Math.floor(Date.now() / 1000);
    return {
      status: 'found',
      contractId,
      network,
      passport,
      credential,
      credentialState: credentialState(credential, passport.status, checkedAt),
      checkedAt,
    };
  } catch {
    return { status: 'unavailable', contractId, network };
  }
}

/** Public explorer links for the network the app is configured for. */
export function explorerBase(network: string): string {
  return `https://stellar.expert/explorer/${network === 'public' ? 'public' : 'testnet'}`;
}
