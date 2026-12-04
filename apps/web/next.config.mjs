import { existsSync } from 'node:fs';
import { PrismaPlugin } from '@prisma/nextjs-monorepo-workaround-plugin';
import { fileURLToPath } from 'node:url';
import { buildCsp, securityHeaders, STATIC_CSP_SOURCE } from './src/lib/security-headers.mjs';

// Monorepo: the single source of truth for secrets is the repo-root .env.
// Next only auto-loads apps/web/.env*, so pull the root file in too.
// loadEnvFile never overrides variables that are already set (real env on
// Vercel, or apps/web/.env.local), and is skipped when the file is absent.
const rootEnv = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Do not advertise the framework.
  poweredByHeader: false,
  // Security headers for every route (src/lib/security-headers.mjs). The
  // Report-Only policy is set here only where the middleware does not run:
  // prerendered pages cannot carry a CSP nonce, so they get the static policy,
  // and the app routes get the nonce policy from the middleware alone. Two
  // sources for one header would depend on which the host applies last.
  async headers() {
    const csp = buildCsp({
      dev: process.env.NODE_ENV !== 'production',
      preview: process.env.VERCEL_ENV === 'preview',
    });
    const all = Object.entries(securityHeaders(csp)).map(([key, value]) => ({ key, value }));
    const isReportOnly = (h) => h.key === 'Content-Security-Policy-Report-Only';
    return [
      { source: '/:path*', headers: all.filter((h) => !isReportOnly(h)) },
      { source: STATIC_CSP_SOURCE, headers: all.filter(isReportOnly) },
    ];
  },
  // Compile workspace packages from source (they ship .ts/.tsx, not built dist).
  transpilePackages: ['@fondealo/ui', '@fondealo/sdk', '@fondealo/types', '@fondealo/database'],
  // pnpm + monorepo: Next's file tracing doesn't copy Prisma's native query
  // engine into the server bundle, so every DB call failed on Vercel.
  webpack: (config, { isServer }) => {
    if (isServer) config.plugins = [...config.plugins, new PrismaPlugin()];
    return config;
  },
};

export default nextConfig;
