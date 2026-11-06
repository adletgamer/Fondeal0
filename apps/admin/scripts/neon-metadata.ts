import { prisma } from '@fondealo/database';

const url = process.env.DATABASE_URL;
if (!url || !new URL(url).hostname.endsWith('.neon.tech')) {
  throw new Error('An explicit Neon connection is required');
}

try {
  const result = await prisma.$transaction(
    async (tx) => {
      await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
      const tables = await tx.$queryRawUnsafe<Array<{ tablename: string }>>(
        "SELECT tablename FROM pg_catalog.pg_tables WHERE schemaname = 'public' ORDER BY tablename",
      );
      const names = new Set(tables.map((table) => table.tablename));
      const migrations = names.has('_prisma_migrations')
        ? await tx.$queryRawUnsafe<Array<{ migration_name: string }>>(
            'SELECT migration_name FROM public._prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name',
          )
        : [];
      const businesses = names.has('Business')
        ? await tx.$queryRawUnsafe<Array<{ count: bigint }>>(
            'SELECT count(*) FROM public."Business"',
          )
        : [];
      const submissions = names.has('KybSubmission')
        ? await tx.$queryRawUnsafe<Array<{ count: bigint }>>(
            'SELECT count(*) FROM public."KybSubmission"',
          )
        : [];
      const nonempty: Array<{ table: string; rows: string }> = [];
      for (const { tablename } of tables) {
        if (tablename === '_prisma_migrations') continue;
        const quoted = tablename.replaceAll('"', '""');
        const count = await tx.$queryRawUnsafe<Array<{ count: bigint }>>(
          `SELECT count(*) FROM public."${quoted}"`,
        );
        if (count[0]?.count && count[0].count > 0n) {
          nonempty.push({ table: tablename, rows: count[0].count.toString() });
        }
      }
      return {
        tableCount: tables.length,
        migrationNames: migrations.map((migration) => migration.migration_name),
        businessRows: businesses[0]?.count.toString() ?? null,
        kybRows: submissions[0]?.count.toString() ?? null,
        nonempty,
      };
    },
    { timeout: 30_000 },
  );
  process.stdout.write(`${JSON.stringify(result)}\n`);
} finally {
  await prisma.$disconnect();
}
