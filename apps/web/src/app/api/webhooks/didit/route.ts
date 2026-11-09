import { handleDiditWebhook, prismaDiditRepository } from '@/lib/kyc/didit-webhook';
import { diditConfig } from '@/lib/providers/didit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Didit verification results for a business representative. The raw body is
 * read before parsing so the `X-Signature` (raw bytes) check stays exact.
 */
export async function POST(request: Request): Promise<Response> {
  const outcome = await handleDiditWebhook({
    rawBody: await request.text(),
    headers: request.headers,
    config: diditConfig(),
    repo: prismaDiditRepository,
  });
  return Response.json(outcome.body, { status: outcome.status });
}
