import { prisma } from '@fondealo/database';
import { statusFromEvent, verifyResendSignature } from '@/lib/waitlist-email/webhook';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Resend delivery events for waitlist emails. Only a signed event can move a
 * row to Delivered or Bounced; acceptance by the provider stays `Sent`.
 */
export async function POST(request: Request): Promise<Response> {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) return Response.json({ error: 'Not configured' }, { status: 503 });
  const body = await request.text();
  if (body.length > 64 * 1024) return Response.json({ error: 'Too large' }, { status: 413 });
  const valid = verifyResendSignature(
    {
      id: request.headers.get('svix-id'),
      timestamp: request.headers.get('svix-timestamp'),
      signature: request.headers.get('svix-signature'),
      body,
    },
    secret,
  );
  if (!valid) return Response.json({ error: 'Invalid signature' }, { status: 401 });

  let event: { type?: unknown; data?: { email_id?: unknown } };
  try {
    event = JSON.parse(body);
  } catch {
    return Response.json({ error: 'Invalid body' }, { status: 400 });
  }
  const change = statusFromEvent(event.type);
  const messageId = event.data?.email_id;
  if (!change || typeof messageId !== 'string') return Response.json({ ignored: true });

  // A bounce may follow a delivery report; a delivery never overrides a bounce.
  await prisma.waitlistEmail.updateMany({
    where: {
      providerMessageId: messageId,
      status: { in: change.status === 'Delivered' ? ['Sent'] : ['Sent', 'Delivered'] },
    },
    data: { status: change.status, [change.field]: new Date() },
  });
  return Response.json({ ok: true });
}
