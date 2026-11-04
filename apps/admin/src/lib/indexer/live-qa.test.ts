import { expect, it } from 'vitest';
import { prisma } from '@fondealo/database';
import { Networks } from '@stellar/stellar-sdk';
import { StellarIndexer } from './ingest';

/** Explicit opt-in. Reads Testnet and writes only chain projections to the configured DB. */
it.skipIf(process.env.RUN_LIVE_INDEXER_QA !== 'true')(
  'ingests the isolated v2 Testnet contracts into the configured projection database',
  async () => {
    const indexer = new StellarIndexer({
      network: 'testnet',
      networkPassphrase: Networks.TESTNET,
      rpcUrl: 'https://soroban-testnet.stellar.org',
      startLedger: 5548617,
      contracts: {
        passport: 'CC5CVPZYGX76Y47CMGCD5CYUDB4DF7ZPRSGFBKZQLHGIMUATQWJGX5OE',
        score: 'CCVN4NAELHU7UTOEEANZ4XFOLLDIH5W3ZELNEN22DXY2X3OOCO44TM7R',
        escrow: 'CCN5BIBVS5TXYTETH3PGOASPK6CPXK6BPQRUX7B3C7TNRGEYRLMXKB6O',
      },
    });
    await indexer.runOnce();
    const eventCount = await prisma.chainEvent.count({
      where: {
        network: 'testnet',
        status: 'Processed',
        contractId: { in: Object.values(indexer.config.contracts) },
      },
    });
    expect(eventCount).toBeGreaterThan(0);
    expect(await indexer.rebuildFromArchive()).toBe(eventCount);
    const passport = await prisma.chainPassport.findFirst({
      where: {
        network: 'testnet',
        contractId: 'CC5CVPZYGX76Y47CMGCD5CYUDB4DF7ZPRSGFBKZQLHGIMUATQWJGX5OE',
      },
    });
    expect(passport?.passportId).toBe('1');
    expect(passport?.dataHash).toMatch(/^0x[0-9a-f]{64}$/i);
    const opportunityCount = await prisma.chainOpportunity.count({
      where: {
        network: 'testnet',
        contractId: indexer.config.contracts.escrow,
      },
    });
    console.info('Live Testnet projection QA', { eventCount, opportunityCount });
  },
  120_000,
);
