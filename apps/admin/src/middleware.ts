import { NextResponse, type NextRequest } from 'next/server';
import { STAFF_COOKIE_NAMES } from '@/lib/auth/session-cookie';
import { buildCsp, securityHeaders } from '@/lib/csp';
import { isCrossOriginMutation } from '@/lib/csrf';

/**
 * Two jobs: put the security headers (with a fresh CSP nonce) on every
 * response, and keep anyone without a session cookie out of every page but
 * /sign-in. The cookie check is only presence, because the Edge runtime cannot
 * verify it; every private page calls `requireStaff()` for the real check.
 */
export function middleware(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const csp = buildCsp(nonce, process.env.NODE_ENV !== 'production');

  const pathname = request.nextUrl.pathname;
  // Auth, activation and cron endpoints validate their own credentials.
  const open =
    ['/sign-in', '/activate', '/forgot-password', '/reset-password'].includes(pathname) ||
    pathname.startsWith('/api/auth/') ||
    pathname === '/api/admin-activation' ||
    pathname.startsWith('/api/internal/');
  let response: NextResponse;
  if (
    isCrossOriginMutation({
      method: request.method,
      pathname,
      origin: request.headers.get('origin'),
      host: request.headers.get('host'),
      forwardedHost: request.headers.get('x-forwarded-host'),
    })
  ) {
    // Explicit 403 instead of the 500 Next raises for a foreign-origin Server Action.
    response = new NextResponse('Forbidden', { status: 403 });
  } else if (!open && !STAFF_COOKIE_NAMES.some((name) => request.cookies.has(name))) {
    if (pathname.startsWith('/api/')) {
      response = NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    } else {
      const url = request.nextUrl.clone();
      url.pathname = '/sign-in';
      url.search = '';
      response = NextResponse.redirect(url);
    }
  } else {
    const headers = new Headers(request.headers);
    headers.set('x-nonce', nonce);
    headers.set('Content-Security-Policy', csp);
    response = NextResponse.next({ request: { headers } });
  }

  for (const [k, v] of Object.entries(securityHeaders(csp))) response.headers.set(k, v);
  return response;
}

export const config = {
  matcher: [{ source: '/((?!_next/static|_next/image|favicon.svg|robots.txt).*)' }],
};
