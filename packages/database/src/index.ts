/**
 * @fondealo/database — a single shared PrismaClient instance.
 *
 * Run `pnpm --filter @fondealo/database db:generate` after installing to
 * generate the client from `prisma/schema.prisma`.
 */
import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma: PrismaClient =
  globalForPrisma.prisma ??
  new PrismaClient({
    // PostgreSQL errors can contain rejected row values, including KYB PII.
    // Callers log stable error codes at their own boundary instead.
    log: [],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

export * from '@prisma/client';
