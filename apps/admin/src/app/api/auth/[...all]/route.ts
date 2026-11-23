import { getAdminAuth } from '@/lib/auth/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function handle(request: Request): Promise<Response> {
  try {
    return await getAdminAuth().handler(request);
  } catch {
    return Response.json({ error: 'Authentication unavailable' }, { status: 503 });
  }
}

export const GET = handle;
export const POST = handle;
