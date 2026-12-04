// @ts-check
/**
 * Security headers for the public web app. Plain .mjs because both
 * next.config.mjs (static headers for every route) and the middleware
 * (per-request nonce on the signed-in routes) build the policy from here.
 *
 * Rollout (docs/ops/web-security-headers.md): the full policy ships as
 * Content-Security-Policy-Report-Only, so a missing source cannot break the
 * Privy login. What is enforced from day one is the part no login flow
 * depends on: nothing may frame the site, no plugins, no <base> hijack.
 */

export const CSP_REPORT_PATH = '/api/csp-report';

/** Routes the middleware covers with the nonce policy. Keep in step with its matcher. */
export const NONCE_CSP_ROUTES = ['onboarding', 'business', 'invest'];

/**
 * next.config `source` for every path outside NONCE_CSP_ROUTES. It excludes by
 * prefix, so a look-alike such as /businessx gets no Report-Only policy; it
 * still gets every enforced header.
 */
export const STATIC_CSP_SOURCE = `/((?!${NONCE_CSP_ROUTES.join('|')}).*)`;

/** Enforced on every response. */
export const ENFORCED_CSP = "frame-ancestors 'none'; object-src 'none'; base-uri 'self'";

// Sources from Privy's CSP guide for @privy-io/react-auth
// (docs.privy.io/security/implementation-guide/content-security-policy).
const PRIVY_FRAMES = [
  'https://auth.privy.io',
  'https://verify.walletconnect.com',
  'https://verify.walletconnect.org',
];
const TURNSTILE = 'https://challenges.cloudflare.com';
const PRIVY_CONNECT = [
  'https://auth.privy.io',
  'wss://relay.walletconnect.com',
  'wss://relay.walletconnect.org',
  'wss://www.walletlink.org',
  'https://*.rpc.privy.systems',
  'https://explorer-api.walletconnect.com',
];
// The app's own browser call: Testnet funding in hooks/use-stellar-wallet.ts.
const STELLAR_CONNECT = ['https://friendbot.stellar.org'];
// Didit needs no entry: the identity check is a top-level navigation to its
// hosted page, which CSP does not govern. Embedding it in an iframe later
// would need frame-src and a camera Permissions-Policy for its origin.

/**
 * Vercel's preview toolbar (vercel.live) is injected on Preview deployments
 * only; Production never loads it.
 */
const VERCEL_PREVIEW = {
  script: ['https://vercel.live'],
  connect: ['https://vercel.live', 'wss://ws-us3.pusher.com'],
  frame: ['https://vercel.live'],
  style: ['https://vercel.live'],
  img: ['https://vercel.live', 'https://vercel.com'],
  font: ['https://vercel.live', 'https://assets.vercel.com'],
};

/**
 * The full policy.
 *
 * - With `nonce` (signed-in routes, rendered per request): scripts run only
 *   with the nonce, or the hash of the theme script in the root layout.
 * - Without it (prerendered pages, which cannot carry a nonce): inline
 *   scripts are allowed, because Next's hydration data is inline. Still no
 *   eval and no third-party script host beyond Turnstile.
 *
 * @param {{ nonce?: string, themeScriptHash?: string, dev?: boolean, preview?: boolean }} [options]
 */
export function buildCsp({ nonce, themeScriptHash, dev = false, preview = false } = {}) {
  const v = preview
    ? VERCEL_PREVIEW
    : { script: [], connect: [], frame: [], style: [], img: [], font: [] };
  const script = nonce
    ? [
        `'self'`,
        `'nonce-${nonce}'`,
        `'strict-dynamic'`,
        ...(themeScriptHash ? [`'${themeScriptHash}'`] : []),
      ]
    : [`'self'`, `'unsafe-inline'`];
  const directives = [
    `default-src 'self'`,
    `script-src ${[...script, TURNSTILE, ...v.script, ...(dev ? [`'unsafe-eval'`] : [])].join(' ')}`,
    `style-src ${[`'self'`, `'unsafe-inline'`, ...v.style].join(' ')}`,
    `img-src ${[`'self'`, 'data:', 'blob:', ...v.img].join(' ')}`,
    `font-src ${[`'self'`, ...v.font].join(' ')}`,
    `connect-src ${[`'self'`, ...PRIVY_CONNECT, ...STELLAR_CONNECT, ...v.connect, ...(dev ? ['ws:'] : [])].join(' ')}`,
    `child-src ${PRIVY_FRAMES.join(' ')}`,
    `frame-src ${[...PRIVY_FRAMES, TURNSTILE, ...v.frame].join(' ')}`,
    `worker-src 'self'`,
    `manifest-src 'self'`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
    `report-uri ${CSP_REPORT_PATH}`,
    `report-to csp`,
  ];
  return directives.join('; ');
}

/**
 * Headers for every response. `reportOnlyCsp` is the full policy from
 * `buildCsp`; it moves to `Content-Security-Policy` when the rollout ends.
 *
 * @param {string} reportOnlyCsp
 * @returns {Record<string, string>}
 */
export function securityHeaders(reportOnlyCsp) {
  return {
    'Content-Security-Policy': ENFORCED_CSP,
    'Content-Security-Policy-Report-Only': reportOnlyCsp,
    'Reporting-Endpoints': `csp="${CSP_REPORT_PATH}"`,
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy':
      'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()',
    'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
    // Privy's wallet and OAuth flows open popups that must keep their opener.
    'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
  };
}
