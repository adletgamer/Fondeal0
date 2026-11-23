import { timingSafeEqual } from 'node:crypto';
import { Networks } from '@stellar/stellar-sdk';
import { PassportChain } from '@/lib/issuance/chain';
import { claimNextIssuance, defer, discoverIssuanceCandidates } from '@/lib/issuance/outbox';
import { HttpIssuerSigningService } from '@/lib/issuance/signing';
import { processIssuance } from '@/lib/issuance/worker';

export const runtime = 'nodejs';
export const maxDuration = 60;

/** External scheduler calls this endpoint with a secret held outside PostgreSQL. */
export async function POST(request: Request): Promise<Response> {
  const cronToken = process.env.ISSUANCE_CRON_TOKEN;
  if (!cronToken || !equalSecret(request.headers.get('authorization') ?? '', `Bearer ${cronToken}`))
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const contractId = required('ISSUANCE_CONTRACT_ID');
    const rpcUrl = required('ISSUANCE_RPC_URL');
    const networkPassphrase = required('ISSUANCE_NETWORK_PASSPHRASE');
    const issuerAddress = required('ISSUANCE_ISSUER_ADDRESS');
    if (networkPassphrase !== Networks.TESTNET && process.env.ENABLE_PUBLIC_ISSUANCE !== 'true')
      throw new Error('Public-network issuance is disabled');
    const chain = new PassportChain({ contractId, rpcUrl, networkPassphrase, issuerAddress });
    const signer = new HttpIssuerSigningService(
      required('ISSUANCE_SIGNER_URL'),
      required('ISSUANCE_SIGNER_TOKEN'),
    );
    const queued = await discoverIssuanceCandidates(25);
    let processed = 0;
    for (let i = 0; i < 5; i += 1) {
      const row = await claimNextIssuance();
      if (!row) break;
      try {
        await processIssuance(row, { chain, signer });
      } catch {
        // Unknown RPC/signing outcomes are retried only after chain query on the next tick.
        await defer(row, 'WORKER_OPERATION_ERROR', 60).catch(() => undefined);
      }
      processed += 1;
    }
    return Response.json({ queued, processed });
  } catch {
    return Response.json({ error: 'Issuance worker unavailable' }, { status: 503 });
  }
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}

function equalSecret(a: string, b: string): boolean {
  const first = Buffer.from(a);
  const second = Buffer.from(b);
  return first.length === second.length && timingSafeEqual(first, second);
}
