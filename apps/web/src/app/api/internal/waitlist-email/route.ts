import { timingSafeEqual } from 'node:crypto';
import { processDueWelcomeEmails } from '@/lib/waitlist-email/deliver';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Retries pending welcome emails. Called by Vercel Cron with `CRON_SECRET`. */
export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get('authorization') ?? '';
  const expected = `Bearer ${secret}`;
  if (
    !secret ||
    given.length !== expected.length ||
    !timingSafeEqual(Buffer.from(given), Buffer.from(expected))
  ) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const counts = await processDueWelcomeEmails();
  return Response.json(counts);
}
