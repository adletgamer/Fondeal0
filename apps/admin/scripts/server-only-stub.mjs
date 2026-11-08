// Lets a plain Node script import modules marked `server-only` (Next aliases it at build time).
import { register } from 'node:module';
register(
  'data:text/javascript,' +
    encodeURIComponent(
      'export async function resolve(s, c, n) { return s === "server-only" ? { url: "data:text/javascript,", shortCircuit: true } : n(s, c); }',
    ),
);
