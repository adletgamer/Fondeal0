import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'),
  transpilePackages: ['@fondealo/ui', '@fondealo/research-db'],
  poweredByHeader: false,
};

export default nextConfig;
