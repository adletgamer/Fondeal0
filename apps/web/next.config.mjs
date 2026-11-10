import { existsSync } from 'node:fs';
import { PrismaPlugin } from '@prisma/nextjs-monorepo-workaround-plugin';
import { fileURLToPath } from 'node:url';
import { buildCsp, securityHeaders } from './src/lib/security-headers.mjs';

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
  // Security headers for every route. Prerendered pages cannot carry a CSP
  // nonce, so they get the static policy; the middleware replaces it with a
  // nonce policy on the signed-in routes (src/lib/security-headers.mjs).
  async headers() {
    const csp = buildCsp({
      dev: process.env.NODE_ENV !== 'production',
      preview: process.env.VERCEL_ENV === 'preview',
    });
    return [
      {
        source: '/:path*',
        headers: Object.entries(securityHeaders(csp)).map(([key, value]) => ({ key, value })),
      },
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
