import { describe, expect, it } from 'vitest';
import {
  Keypair,
  TransactionBuilder,
  Account,
  BASE_FEE,
  Operation,
  Networks,
} from '@stellar/stellar-sdk';
import { attachVerifiedIssuerSignature } from './signing';

const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');

describe('external issuer signature boundary', () => {
  it('accepts only a valid signature from the transaction source', () => {
    const issuer = Keypair.random();
    const wrong = Keypair.random();
    const unsigned = new TransactionBuilder(new Account(issuer.publicKey(), '1'), {
      fee: BASE_FEE,
      networkPassphrase: Networks.TESTNET,
    })
      .addOperation(Operation.bumpSequence({ bumpTo: '2' }))
      .setTimeout(60)
      .build();
    const unsignedXdr = unsigned.toXDR();
    const signature = hex(issuer.sign(unsigned.hash()));
    const signed = attachVerifiedIssuerSignature(
      unsignedXdr,
      signature,
      issuer.publicKey(),
      Networks.TESTNET,
    );
    expect(signed.hash).toBe(hex(unsigned.hash()));
    expect(signed.signedXdr).not.toBe(unsignedXdr);
    expect(() =>
      attachVerifiedIssuerSignature(
        unsignedXdr,
        hex(wrong.sign(unsigned.hash())),
        issuer.publicKey(),
        Networks.TESTNET,
      ),
    ).toThrow('verification failed');
  });
});
