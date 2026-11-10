import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { summarizeCspReports } from './csp-report';
import {
  buildCsp,
  ENFORCED_CSP,
  NONCE_CSP_ROUTES,
  securityHeaders,
  STATIC_CSP_SOURCE,
} from './security-headers.mjs';
import { config as middlewareConfig } from '../middleware';
import { THEME_INIT_SCRIPT, THEME_INIT_SCRIPT_CSP_HASH } from './theme';

const directive = (csp: string, name: string) =>
  csp
    .split('; ')
    .find((d) => d.startsWith(`${name} `))
    ?.split(' ')
    .slice(1) ?? [];

describe('security headers', () => {
  const headers = securityHeaders(buildCsp());

  it('forbids framing on every response, enforced', () => {
    expect(headers['Content-Security-Policy']).toContain(`frame-ancestors 'none'`);
    expect(headers['X-Frame-Options']).toBe('DENY');
  });

  it('enforces only what no login flow depends on while the rollout lasts', () => {
    expect(ENFORCED_CSP).toBe(`frame-ancestors 'none'; object-src 'none'; base-uri 'self'`);
    expect(headers['Content-Security-Policy-Report-Only']).toBe(buildCsp());
  });

  it('sets the remaining hardening headers', () => {
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    expect(headers['Permissions-Policy']).toContain('camera=()');
    expect(headers['Strict-Transport-Security']).toContain('includeSubDomains');
    expect(headers['Reporting-Endpoints']).toBe('csp="/api/csp-report"');
  });
});

describe('content security policy', () => {
  it('uses the nonce and the theme script hash, never unsafe-inline, on app routes', () => {
    const script = directive(
      buildCsp({ nonce: 'abc', themeScriptHash: THEME_INIT_SCRIPT_CSP_HASH }),
      'script-src',
    );
    expect(script).toContain(`'nonce-abc'`);
    expect(script).toContain(`'strict-dynamic'`);
    expect(script).toContain(`'${THEME_INIT_SCRIPT_CSP_HASH}'`);
    expect(script).not.toContain(`'unsafe-inline'`);
    expect(script).not.toContain(`'unsafe-eval'`);
  });

  it('never allows eval in production, with or without a nonce', () => {
    expect(buildCsp()).not.toContain('unsafe-eval');
    expect(buildCsp({ dev: true })).toContain('unsafe-eval');
  });

  it('allows exactly the Privy, WalletConnect, Turnstile and Friendbot origins', () => {
    const csp = buildCsp({ nonce: 'abc' });
    expect(directive(csp, 'connect-src')).toEqual([
      `'self'`,
      'https://auth.privy.io',
      'wss://relay.walletconnect.com',
      'wss://relay.walletconnect.org',
      'wss://www.walletlink.org',
      'https://*.rpc.privy.systems',
      'https://explorer-api.walletconnect.com',
      'https://friendbot.stellar.org',
    ]);
    expect(directive(csp, 'frame-src')).toEqual([
      'https://auth.privy.io',
      'https://verify.walletconnect.com',
      'https://verify.walletconnect.org',
      'https://challenges.cloudflare.com',
    ]);
    expect(directive(csp, 'font-src')).toEqual([`'self'`]);
    expect(csp).not.toContain('googleapis');
    expect(csp).not.toContain('gstatic');
  });

  it('adds the Vercel toolbar origins on Preview only', () => {
    expect(buildCsp()).not.toContain('vercel.live');
    expect(directive(buildCsp({ preview: true }), 'frame-src')).toContain('https://vercel.live');
  });

  it('keeps the theme script hash in step with the script', () => {
    const hash = createHash('sha256').update(THEME_INIT_SCRIPT).digest('base64');
    expect(THEME_INIT_SCRIPT_CSP_HASH).toBe(`sha256-${hash}`);
  });
});

describe('who sets the report-only policy', () => {
  const staticSource = new RegExp(`^${STATIC_CSP_SOURCE}$`);

  it('leaves the app routes to the middleware, so the header has one source', () => {
    for (const path of ['/onboarding', '/business', '/business/verify', '/invest/market']) {
      expect(staticSource.test(path), path).toBe(false);
    }
    for (const path of ['/', '/en', '/privacidad', '/api/health', '/_next/static/x.js']) {
      expect(staticSource.test(path), path).toBe(true);
    }
  });

  it('covers exactly the routes in the middleware matcher', () => {
    expect(middlewareConfig.matcher.map((m) => m.split('/')[1])).toEqual(NONCE_CSP_ROUTES);
  });
});

describe('CSP report summary', () => {
  it('reads the report-uri format and drops query strings', () => {
    const [report] = summarizeCspReports(
      JSON.stringify({
        'csp-report': {
          'effective-directive': 'connect-src',
          'blocked-uri': 'https://evil.example/collect?token=secret#frag',
          'document-uri': 'https://www.fondealo.xyz/onboarding?email=a@b.pe',
          disposition: 'report',
          'script-sample': 'alert(1)',
        },
      }),
    );
    expect(report).toEqual({
      directive: 'connect-src',
      blocked: 'https://evil.example/collect',
      page: 'https://www.fondealo.xyz/onboarding',
      disposition: 'report',
    });
  });

  it('reads the Reporting API format and caps the batch', () => {
    const one = {
      type: 'csp-violation',
      body: { effectiveDirective: 'script-src-elem', blockedURL: 'inline', documentURL: 'x' },
    };
    const reports = summarizeCspReports(JSON.stringify(Array(9).fill(one)));
    expect(reports).toHaveLength(5);
    expect(reports[0]).toMatchObject({ directive: 'script-src-elem', blocked: 'inline' });
  });

  it('ignores anything that is not a CSP report', () => {
    expect(summarizeCspReports('not json')).toEqual([]);
    expect(summarizeCspReports('"text"')).toEqual([]);
    expect(summarizeCspReports(JSON.stringify({ other: 1 }))).toEqual([]);
    expect(summarizeCspReports(JSON.stringify([{ type: 'deprecation', body: {} }]))).toEqual([]);
  });
});

describe('fonts', () => {
  const sources = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      if (name === 'node_modules' || name.startsWith('.')) return [];
      const path = join(dir, name);
      if (statSync(path).isDirectory()) return sources(path);
      return /\.(ts|tsx|mjs|css)$/.test(name) ? [path] : [];
    });

  it('loads no font from Google in any app, so the build needs no network', () => {
    const apps = fileURLToPath(new URL('../../..', import.meta.url));
    const offenders = ['web', 'admin', 'team']
      .flatMap((app) => sources(join(apps, app, 'src')))
      .filter((file) => !file.endsWith('security-headers.test.ts'))
      .filter((file) =>
        /from 'next\/font\/google'|fonts\.(googleapis|gstatic)\.com/.test(
          readFileSync(file, 'utf8'),
        ),
      );
    expect(offenders).toEqual([]);
  });
});
