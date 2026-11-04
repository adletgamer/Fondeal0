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
    const signature = issuer.sign(unsigned.hash()).toString('hex');
    const signed = attachVerifiedIssuerSignature(
      unsignedXdr,
      signature,
      issuer.publicKey(),
      Networks.TESTNET,
    );
    expect(signed.hash).toBe(unsigned.hash().toString('hex'));
    expect(signed.signedXdr).not.toBe(unsignedXdr);
    expect(() =>
      attachVerifiedIssuerSignature(
        unsignedXdr,
        wrong.sign(unsigned.hash()).toString('hex'),
        issuer.publicKey(),
        Networks.TESTNET,
      ),
    ).toThrow('verification failed');
  });
});
