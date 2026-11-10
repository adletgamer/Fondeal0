import { NextResponse } from 'next/server';
import { summarizeCspReports } from '@/lib/csp-report';

export const dynamic = 'force-dynamic';

const MAX_BODY_BYTES = 8 * 1024;

/**
 * Receives browser CSP violation reports while the policy is in Report-Only.
 * Anyone can post here, so it reads a bounded body, keeps a fixed set of
 * short fields (no query strings, no script samples, no IP) and always
 * answers 204. The log line is the whole product: read it in Vercel's logs.
 */
export async function POST(request: Request) {
  const declared = Number(request.headers.get('content-length') ?? '0');
  if (declared > MAX_BODY_BYTES) return new NextResponse(null, { status: 413 });

  let text = '';
  try {
    text = await request.text();
  } catch {
    return new NextResponse(null, { status: 204 });
  }
  if (text.length > MAX_BODY_BYTES) return new NextResponse(null, { status: 413 });

  for (const report of summarizeCspReports(text)) {
    console.warn('[csp-report]', JSON.stringify(report));
  }
  return new NextResponse(null, { status: 204 });
}
