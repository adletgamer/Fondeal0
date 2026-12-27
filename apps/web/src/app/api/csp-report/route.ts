import { NextResponse } from 'next/server';
import { summarizeCspReports } from '@/lib/csp-report';

export const dynamic = 'force-dynamic';

const MAX_BODY_BYTES = 8 * 1024;

/** The body as text, or null once it passes the cap. Content-Length can be absent or wrong. */
async function readCapped(request: Request): Promise<string | null> {
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/**
 * Receives browser CSP violation reports while the policy is in Report-Only.
 * Anyone can post here, so it stops reading at 8 KB (413), keeps a fixed set
 * of short fields (no query strings, no script samples, no IP) and otherwise
 * answers 204. The log line is the whole product: read it in Vercel's logs.
 */
export async function POST(request: Request) {
  let text: string | null;
  try {
    text = await readCapped(request);
  } catch {
    return new NextResponse(null, { status: 204 });
  }
  if (text === null) return new NextResponse(null, { status: 413 });

  for (const report of summarizeCspReports(text)) {
    console.warn('[csp-report]', JSON.stringify(report));
  }
  return new NextResponse(null, { status: 204 });
}
