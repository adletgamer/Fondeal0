import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { SESSION_COOKIE_NAME } from '@/lib/auth/session-cookie';
import { config, middleware } from './middleware';

const request = (path: string, cookie?: string) =>
  new NextRequest(`https://www.fondealo.xyz${path}`, {
    headers: cookie ? { cookie } : undefined,
  });

const nonceOf = (csp: string | null) => csp?.match(/'nonce-([^']+)'/)?.[1];

describe('web middleware', () => {
  it('covers the sign-in page and both private areas', () => {
    expect(config.matcher).toEqual(['/onboarding', '/business/:path*', '/invest/:path*']);
  });

  it.each(['/business', '/business/verify', '/invest', '/invest/portfolio'])(
    'sends %s to onboarding when there is no session cookie, with headers on the redirect',
    (path) => {
      const response = middleware(request(`${path}?next=x`));
      expect(response.status).toBe(307);
      expect(response.headers.get('location')).toBe('https://www.fondealo.xyz/onboarding');
      expect(response.headers.get('X-Frame-Options')).toBe('DENY');
      expect(response.headers.get('Content-Security-Policy-Report-Only')).toContain(
        `frame-ancestors 'none'`,
      );
    },
  );

  it('does not treat a look-alike prefix as protected', () => {
    expect(middleware(request('/businessx')).status).toBe(200);
  });

  it('lets a request with a session cookie through', () => {
    const response = middleware(request('/business', `${SESSION_COOKIE_NAME}=token`));
    expect(response.status).toBe(200);
    expect(response.headers.get('location')).toBeNull();
  });

  it('puts a fresh nonce in the report-only policy and hands it to Next', () => {
    const first = middleware(request('/onboarding'));
    const second = middleware(request('/onboarding'));
    const csp = first.headers.get('Content-Security-Policy-Report-Only');
    const nonce = nonceOf(csp);

    expect(nonce).toBeTruthy();
    expect(nonce).not.toBe(nonceOf(second.headers.get('Content-Security-Policy-Report-Only')));
    expect(csp).toContain(`'strict-dynamic'`);
    const script = csp?.split('; ').find((d) => d.startsWith('script-src ')) ?? '';
    expect(script).not.toContain(`'unsafe-inline'`);
    // Next takes the nonce from the forwarded request header.
    expect(first.headers.get('x-middleware-request-content-security-policy-report-only')).toBe(csp);
    expect(first.headers.get('x-middleware-request-x-nonce')).toBe(nonce);
    expect(first.headers.get('x-middleware-request-content-security-policy')).toBe(csp);
  });

  it('leaves the enforced policy to next.config, so it cannot hide the nonce from Next', () => {
    expect(middleware(request('/onboarding')).headers.get('Content-Security-Policy')).toBeNull();
  });

  it('sets the full header set on app routes', () => {
    const response = middleware(request('/onboarding'));
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(response.headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
    expect(response.headers.get('Permissions-Policy')).toContain('geolocation=()');
    expect(response.headers.get('Strict-Transport-Security')).toContain('max-age=63072000');
  });
});
