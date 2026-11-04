import { describe, expect, it } from 'vitest';
import type { rpc } from '@stellar/stellar-sdk';
import { Contract, xdr } from '@stellar/stellar-sdk';
import { decodeEvent } from './events';

// Captured read-only from Testnet v2 Passport, ledger 5548658, transaction 79d7ee...fe24e.
const CONTRACT = 'CC5CVPZYGX76Y47CMGCD5CYUDB4DF7ZPRSGFBKZQLHGIMUATQWJGX5OE';
const TX = '79d7ee9ae11ce58de403209257ddf948323d8c7ae62b65f6461acf44d09fe24e';
const raw: rpc.Api.EventResponse = {
  id: '0023831304646717440-0000000000',
  type: 'contract',
  ledger: 5548658,
  ledgerClosedAt: '2026-11-04T04:34:00Z',
  transactionIndex: 0,
  operationIndex: 0,
  inSuccessfulContractCall: true,
  txHash: TX,
  contractId: new Contract(CONTRACT),
  topic: [
    xdr.ScVal.fromXDR('AAAADwAAAAZpc3N1ZWQAAA==', 'base64'),
    xdr.ScVal.fromXDR('AAAAEgAAAAAAAAAA/SmYuAX2FIGA1djq5nSL4HYWKgvuQxWHnis+Lg3+Huc=', 'base64'),
  ],
  value: xdr.ScVal.fromXDR(
    'AAAAEQAAAAEAAAACAAAADwAAAAtwYXNzcG9ydF9pZAAAAAAFAAAAAAAAAAEAAAAPAAAABXNjb3JlAAAAAAAAAwAAAfQ=',
    'base64',
  ),
};

describe('Soroban event decoding', () => {
  it('uses actual XDR topics and preserves network, contract, tx and position identity', () => {
    const event = decodeEvent(raw, 'testnet', CONTRACT);
    expect(event.topic).toBe('issued');
    expect(event.value).toEqual({ passport_id: 1n, score: 500 });
    expect(event.subject).toMatch(/^G[A-Z2-7]{55}$/);
    expect(event.id).toBe(`testnet|${CONTRACT}|${TX}|${raw.id}`);
  });

  it('rejects an event from another contract', () => {
    expect(() =>
      decodeEvent(raw, 'testnet', 'CCN5BIBVS5TXYTETH3PGOASPK6CPXK6BPQRUX7B3C7TNRGEYRLMXKB6O'),
    ).toThrow('EVENT_CONTRACT_MISMATCH');
  });
});
