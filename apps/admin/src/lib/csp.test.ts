import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildCsp, securityHeaders } from './csp';

describe('CSP', () => {
  const prod = buildCsp('abc123', false);

  it('allows scripts only with the nonce, and never eval, in production', () => {
    expect(prod).toContain(`script-src 'self' 'nonce-abc123' 'strict-dynamic'`);
    expect(prod).not.toContain('unsafe-eval');
    expect(prod).not.toMatch(/script-src[^;]*unsafe-inline/);
  });

  it('forbids framing, plugins, foreign origins and base-tag tricks', () => {
    for (const d of [
      `frame-ancestors 'none'`,
      `object-src 'none'`,
      `base-uri 'self'`,
      `form-action 'self'`,
      `connect-src 'self'`,
      `default-src 'self'`,
    ]) {
      expect(prod).toContain(d);
    }
    expect(prod).not.toMatch(/https?:\/\//);
  });

  it('allows eval only in development', () => {
    expect(buildCsp('n', true)).toContain(`'unsafe-eval'`);
  });
});

describe('security headers', () => {
  const h = securityHeaders('csp');
  it('keep the app unframed, uncached and out of search', () => {
    expect(h['X-Frame-Options']).toBe('DENY');
    expect(h['Cache-Control']).toBe('no-store');
    expect(h['X-Robots-Tag']).toContain('noindex');
    expect(h['Referrer-Policy']).toBe('no-referrer');
    expect(h['X-Content-Type-Options']).toBe('nosniff');
    expect(h['Content-Security-Policy']).toBe('csp');
  });
});

describe('nonce reaches every page', () => {
  // A prerendered page has no per-request nonce, so the CSP blocks its scripts
  // and forms like /activate submit natively and do nothing (2026-11-08 incident).
  const app = fileURLToPath(new URL('../app/', import.meta.url));

  it('renders every page per request from the root layout', () => {
    const layout = readFileSync(join(app, 'layout.tsx'), 'utf8');
    expect(layout).toMatch(/await connection\(\)/);
  });

  it('never opts a page back into static rendering', () => {
    const files = (readdirSync(app, { recursive: true }) as string[]).filter((f) =>
      /\.(ts|tsx)$/.test(f),
    );
    for (const file of files) {
      expect(readFileSync(join(app, file), 'utf8'), file).not.toMatch(
        /dynamic\s*=\s*['"]force-static['"]|generateStaticParams/,
      );
    }
  });
});
