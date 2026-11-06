import { Shell } from '@/components/shell';
import { CaseQueue } from '@/components/case-queue';
import { requireStaff } from '@/lib/auth/staff';
import { listCases } from '@/lib/data';
import { adminEnv } from '@/lib/env';

export const dynamic = 'force-dynamic';

export default async function QueuePage({
  searchParams,
}: {
  searchParams: Promise<{ estado?: string; q?: string; pagina?: string }>;
}) {
  const staff = await requireStaff('case.read');
  const { estado, q, pagina } = await searchParams;
  const now = new Date();
  const result = await listCases(staff, now, { filter: estado, query: q, page: Number(pagina) });

  return (
    <Shell staff={staff} env={adminEnv()} active="/">
      <CaseQueue cases={result.cases} filter={result.filter} now={now} pageData={result} />
    </Shell>
  );
}
