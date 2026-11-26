import { PrismaPlugin } from '@prisma/nextjs-monorepo-workaround-plugin';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // The back-office must not advertise its framework.
  poweredByHeader: false,
  outputFileTracingRoot: workspaceRoot,
  transpilePackages: ['@fondealo/ui', '@fondealo/types'],
  webpack: (config, { isServer }) => {
    if (isServer) config.plugins = [...config.plugins, new PrismaPlugin()];
    return config;
  },
};

export default nextConfig;
