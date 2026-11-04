import { Buffer } from 'node:buffer';
import { Keypair, TransactionBuilder, xdr, type Transaction } from '@stellar/stellar-sdk';

export interface IssuerSigningService {
  /** The service signs only the 32-byte Stellar transaction hash. */
  signHash(hashHex: string, expectedAddress: string, networkPassphrase: string): Promise<string>;
}

/** No private key enters the app, its database, or its logs. */
export class HttpIssuerSigningService implements IssuerSigningService {
  constructor(
    private readonly endpoint: string,
    private readonly bearerToken: string,
  ) {
    if (!endpoint.startsWith('https://') || !bearerToken)
      throw new Error('Issuer signing service must use HTTPS and an access token');
  }

  async signHash(
    hashHex: string,
    expectedAddress: string,
    networkPassphrase: string,
  ): Promise<string> {
    const response = await fetch(this.endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${this.bearerToken}` },
      body: JSON.stringify({ hashHex, expectedAddress, networkPassphrase }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) throw new Error(`Issuer signing service returned ${response.status}`);
    const body: unknown = await response.json();
    if (
      !body ||
      typeof body !== 'object' ||
      !('signatureHex' in body) ||
      typeof body.signatureHex !== 'string'
    )
      throw new Error('Issuer signing service returned an invalid response');
    return body.signatureHex;
  }
}

export function attachVerifiedIssuerSignature(
  unsignedXdr: string,
  signatureHex: string,
  issuer: string,
  networkPassphrase: string,
): { hash: string; signedXdr: string } {
  const tx = TransactionBuilder.fromXDR(unsignedXdr, networkPassphrase) as Transaction;
  const hash = Buffer.from(tx.hash());
  if (!/^(0x)?[0-9a-fA-F]{128}$/.test(signatureHex))
    throw new Error('Issuer signature is not 64 bytes');
  const signature = Buffer.from(signatureHex.replace(/^0x/, ''), 'hex');
  const publicKey = Keypair.fromPublicKey(issuer);
  if (!publicKey.verify(hash, signature)) throw new Error('Issuer signature verification failed');
  tx.signatures.push(new xdr.DecoratedSignature({ hint: publicKey.signatureHint(), signature }));
  return { hash: hash.toString('hex'), signedXdr: tx.toXDR() };
}
