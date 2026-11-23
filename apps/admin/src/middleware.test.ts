import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { STAFF_COOKIE_NAMES } from '@/lib/auth/session-cookie';
import { middleware } from './middleware';

afterEach(() => vi.unstubAllEnvs());

const req = (path: string, cookie?: string) =>
  new NextRequest(`https://admin.example${path}`, {
    headers: cookie ? { cookie: `${STAFF_COOKIE_NAMES[0]}=${cookie}` } : {},
  });

describe('middleware', () => {
  it('sends a visitor without a session cookie to /sign-in', () => {
    const res = middleware(req('/cases/anything'));
    expect(res.status).toBe(307);
    expect(new URL(res.headers.get('location')!).pathname).toBe('/sign-in');
  });

  it('lets /sign-in render for anyone', () => {
    const res = middleware(req('/sign-in'));
    expect(res.headers.get('location')).toBeNull();
  });

  it('lets auth and activation endpoints validate their own credentials', () => {
    for (const path of [
      '/api/auth/sign-in/email',
      '/api/admin-activation',
      '/activate',
      '/api/internal/stellar-indexer',
    ]) {
      expect(middleware(req(path)).headers.get('location')).toBeNull();
    }
  });

  it('does not open private pages in Preview', () => {
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.stubEnv('NODE_ENV', 'development');
    expect(middleware(req('/cases/anything')).status).toBe(307);
  });

  it('keeps production closed to everyone without a cookie', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('ADMIN_ENV', 'production');
    expect(middleware(req('/')).status).toBe(307);
  });

  it('lets a request with the cookie through (the page still verifies it)', () => {
    const res = middleware(req('/', 'x'));
    expect(res.headers.get('location')).toBeNull();
  });

  it('rejects anonymous API requests without redirecting', () => {
    expect(middleware(req('/api/private')).status).toBe(401);
  });

  it('puts the security headers on every response, redirects included', () => {
    vi.stubEnv('ADMIN_PREVIEW_FIXTURES', '0');
    for (const res of [middleware(req('/')), middleware(req('/sign-in'))]) {
      expect(res.headers.get('X-Frame-Options')).toBe('DENY');
      expect(res.headers.get('Content-Security-Policy')).toContain('nonce-');
      expect(res.headers.get('Cache-Control')).toBe('no-store');
    }
  });

  it('uses a fresh nonce on each request', () => {
    const a = middleware(req('/sign-in')).headers.get('Content-Security-Policy');
    const b = middleware(req('/sign-in')).headers.get('Content-Security-Policy');
    expect(a).not.toBe(b);
  });
});
