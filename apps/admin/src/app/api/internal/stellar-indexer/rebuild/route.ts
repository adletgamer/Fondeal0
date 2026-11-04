import { timingSafeEqual } from 'node:crypto';
import { Networks } from '@stellar/stellar-sdk';
import { StellarIndexer } from '@/lib/indexer/ingest';

export const runtime = 'nodejs';
export const maxDuration = 300;

/** Explicit recovery endpoint; refuses gaps and keeps the immutable event archive. */
export async function POST(request: Request): Promise<Response> {
  const token = process.env.INDEXER_REBUILD_TOKEN;
  const provided = Buffer.from(request.headers.get('authorization') ?? '');
  const expected = Buffer.from(`Bearer ${token ?? ''}`);
  if (!token || provided.length !== expected.length || !timingSafeEqual(provided, expected))
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const passphrase = required('INDEXER_NETWORK_PASSPHRASE');
    if (passphrase !== Networks.TESTNET && process.env.ENABLE_PUBLIC_INDEXER !== 'true')
      throw new Error('Public network rebuild is disabled');
    const indexer = new StellarIndexer({
      network: passphrase === Networks.TESTNET ? 'testnet' : 'public',
      networkPassphrase: passphrase,
      rpcUrl: required('INDEXER_RPC_URL'),
      startLedger: Number(required('INDEXER_START_LEDGER')),
      contracts: {
        passport: required('INDEXER_PASSPORT_CONTRACT_ID'),
        score: required('INDEXER_SCORE_CONTRACT_ID'),
        escrow: required('INDEXER_ESCROW_CONTRACT_ID'),
      },
    });
    const rebuilt = await indexer.rebuildFromArchive();
    return Response.json({ rebuilt });
  } catch (error) {
    const code = error instanceof Error ? error.message : 'REBUILD_FAILED';
    console.error('[stellar-indexer] rebuild failed', { code });
    return Response.json({ error: code }, { status: 503 });
  }
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}
