import { headers } from 'next/headers';

/** Additional same-origin guard for Server Actions; Next's action checks remain enabled too. */
export async function assertSameOrigin(): Promise<void> {
  const requestHeaders = await headers();
  const origin = requestHeaders.get('origin');
  const host = requestHeaders.get('host') ?? requestHeaders.get('x-forwarded-host');
  if (!origin || !host) throw new Error('Solicitud de origen no confiable.');
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new Error('Solicitud de origen no confiable.');
  }
  if (originHost.toLowerCase() !== host.toLowerCase())
    throw new Error('Solicitud de origen no confiable.');
}
