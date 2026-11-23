import { assertProductionDatabase } from '@/lib/database-target';

/**
 * Runs once when a server instance starts, before it serves a request. A
 * production Admin pointed at the preview database, or connecting as the
 * database owner, fails here instead of serving anyone (ADR-0017).
 */
export function register(): void {
  if (process.env.NEXT_RUNTIME === 'nodejs') assertProductionDatabase();
}
