import { Buffer } from 'node:buffer';
import { PassportClient } from '@fondealo/sdk/passport';
import { rpc, TransactionBuilder, type Transaction } from '@stellar/stellar-sdk';
import { normalizeHash } from './eligibility';

export interface ChainConfig {
  contractId: string;
  rpcUrl: string;
  networkPassphrase: string;
  issuerAddress: string;
}

export class PassportChain {
  readonly passport: PassportClient;
  private readonly rpc: rpc.Server;

  constructor(readonly config: ChainConfig) {
    if (
      !config.contractId ||
      !config.networkPassphrase ||
      !config.issuerAddress ||
      !config.rpcUrl.startsWith('https://')
    )
      throw new Error('Explicit Passport contract, issuer, network and HTTPS RPC are required');
    this.passport = new PassportClient(config.contractId, {
      rpcUrl: config.rpcUrl,
      networkPassphrase: config.networkPassphrase,
    });
    this.rpc = new rpc.Server(config.rpcUrl);
  }

  async assertIssuer(): Promise<void> {
    if ((await this.passport.getIssuer()) !== this.config.issuerAddress)
      throw new Error('Configured issuer does not match contract role');
  }

  async transactionStatus(hash: string): Promise<'SUCCESS' | 'FAILED' | 'NOT_FOUND'> {
    const response = await this.rpc.getTransaction(hash);
    return response.status;
  }

  async submit(signedXdr: string, expectedHash: string): Promise<void> {
    const tx = TransactionBuilder.fromXDR(signedXdr, this.config.networkPassphrase) as Transaction;
    if (Buffer.from(tx.hash()).toString('hex') !== expectedHash)
      throw new Error('Stored transaction hash mismatch');
    const result = await this.rpc.sendTransaction(tx);
    if (result.status === 'ERROR') throw new Error('Soroban RPC rejected signed transaction');
    if (result.hash !== expectedHash)
      throw new Error('Soroban RPC returned another transaction hash');
  }

  async verifiedState(
    business: string,
    submissionHash: string,
    credentialHash: string,
    expiry: number,
  ): Promise<Awaited<ReturnType<PassportClient['get']>> | null> {
    const passport = await this.passport.get(business);
    if (
      !passport ||
      passport.status !== 'Active' ||
      passport.kybStatus !== 'Accepted' ||
      normalizeHash(passport.dataHash) !== normalizeHash(submissionHash)
    )
      return null;
    const credential = await this.passport.getCredential(business);
    if (
      !credential ||
      normalizeCredentialHash(credential['data_hash']) !== normalizeHash(credentialHash) ||
      Number(credential['expires_at']) !== expiry
    )
      return null;
    if (!(await this.passport.isCredentialValid(business))) return null;
    return passport;
  }
}

function normalizeCredentialHash(value: unknown): string {
  if (value instanceof Uint8Array)
    return Array.from(value, (byte) => byte.toString(16).padStart(2, '0')).join('');
  if (typeof value === 'string') return normalizeHash(value);
  return '';
}
