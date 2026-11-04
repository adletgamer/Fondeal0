import { timingSafeEqual } from 'node:crypto';
import { Networks } from '@stellar/stellar-sdk';
import { StellarIndexer } from '@/lib/indexer/ingest';
import { ReputationWorker } from '@/lib/indexer/reconcile';
import { HttpIssuerSigningService } from '@/lib/issuance/signing';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request: Request): Promise<Response> {
  const token = process.env.INDEXER_CRON_TOKEN;
  if (!token || !sameSecret(request.headers.get('authorization') ?? '', `Bearer ${token}`))
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const networkPassphrase = required('INDEXER_NETWORK_PASSPHRASE');
    if (networkPassphrase !== Networks.TESTNET && process.env.ENABLE_PUBLIC_INDEXER !== 'true')
      throw new Error('Public network indexing requires explicit configuration');
    const network = networkPassphrase === Networks.TESTNET ? 'testnet' : 'public';
    const rpcUrl = required('INDEXER_RPC_URL');
    const contracts = {
      passport: required('INDEXER_PASSPORT_CONTRACT_ID'),
      score: required('INDEXER_SCORE_CONTRACT_ID'),
      escrow: required('INDEXER_ESCROW_CONTRACT_ID'),
    };
    const indexer = new StellarIndexer({
      network,
      networkPassphrase,
      rpcUrl,
      contracts,
      startLedger: Number(required('INDEXER_START_LEDGER')),
    });
    const indexed = await indexer.runOnce();
    const mismatches = await indexer.auditRecent(5);
    let reconciled = 0;
    if (
      process.env.REPUTATION_KEEPER_ADDRESS &&
      process.env.REPUTATION_SIGNER_URL &&
      process.env.REPUTATION_SIGNER_TOKEN
    ) {
      const signer = new HttpIssuerSigningService(
        process.env.REPUTATION_SIGNER_URL,
        process.env.REPUTATION_SIGNER_TOKEN,
      );
      const worker = new ReputationWorker(
        {
          network,
          networkPassphrase,
          rpcUrl,
          escrowContractId: contracts.escrow,
          scoreContractId: contracts.score,
          passportContractId: contracts.passport,
          keeperAddress: process.env.REPUTATION_KEEPER_ADDRESS,
        },
        signer,
      );
      reconciled = await worker.runOnce();
    }
    return Response.json({ indexed, mismatches, reconciled });
  } catch (error) {
    const code = error instanceof Error ? error.message : 'INDEXER_UNAVAILABLE';
    console.error('[stellar-indexer]', { code });
    return Response.json({ error: code }, { status: 503 });
  }
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}

function sameSecret(a: string, b: string): boolean {
  const first = Buffer.from(a);
  const second = Buffer.from(b);
  return first.length === second.length && timingSafeEqual(first, second);
}
