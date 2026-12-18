import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE_NAME } from '@/lib/auth/session-cookie';
import { buildCsp, securityHeaders } from '@/lib/security-headers.mjs';
import { THEME_INIT_SCRIPT_CSP_HASH } from '@/lib/theme';

/**
 * Two jobs on the app routes (/onboarding, /business, /invest).
 *
 * 1. First line of defense against route bypass: /business and /invest must
 *    not be reachable — not even their login-prompt shell — by a request that
 *    carries no session cookie at all. This only checks for the cookie's
 *    *presence* (cheap, Edge-safe, no crypto or DB); the layouts underneath
 *    (apps/web/src/app/business/layout.tsx, .../invest/layout.tsx) do the real
 *    work of verifying the token's signature and checking the persisted role
 *    via `getSession()`, which needs the Node.js runtime for Prisma.
 *
 * 2. Security headers with a per-request CSP nonce. These routes render per
 *    request, so their scripts can carry one. Every other route is
 *    prerendered and gets the static headers from next.config.mjs.
 */
const PROTECTED_PREFIXES = ['/business', '/invest'];

export function middleware(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const csp = buildCsp({
    nonce,
    themeScriptHash: THEME_INIT_SCRIPT_CSP_HASH,
    dev: process.env.NODE_ENV !== 'production',
    preview: process.env.VERCEL_ENV === 'preview',
  });

  const { pathname } = request.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  let response: NextResponse;
  if (isProtected && !request.cookies.has(SESSION_COOKIE_NAME)) {
    const url = request.nextUrl.clone();
    url.pathname = '/onboarding';
    url.search = '';
    response = NextResponse.redirect(url);
  } else {
    // Next takes the nonce for its own scripts from the request's
    // Content-Security-Policy header, and only falls back to Report-Only when
    // that one is absent, so the nonce policy is forwarded under both names.
    const headers = new Headers(request.headers);
    headers.set('x-nonce', nonce);
    headers.set('Content-Security-Policy', csp);
    headers.set('Content-Security-Policy-Report-Only', csp);
    response = NextResponse.next({ request: { headers } });
  }

  // The enforced Content-Security-Policy comes from next.config.mjs. Setting it
  // here too would hide the nonce: Next copies middleware response headers
  // onto the request, and the enforced policy has no script-src to read.
  for (const [k, v] of Object.entries(securityHeaders(csp))) {
    if (k !== 'Content-Security-Policy') response.headers.set(k, v);
  }
  return response;
}

export const config = {
  matcher: ['/onboarding', '/business/:path*', '/invest/:path*'],
};
