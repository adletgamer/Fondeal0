import { researchDb } from '@fondealo/research-db';

/** Atomic UTC-hour buckets shared by serverless instances. */
export async function allowTeamAction(
  memberId: string,
  action: string,
  maximum: number,
): Promise<boolean> {
  const now = new Date();
  const windowStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), now.getUTCHours()),
  );
  const window = await researchDb.teamActionWindow.upsert({
    where: { memberId_action_windowStart: { memberId, action, windowStart } },
    create: { memberId, action, windowStart, count: 1 },
    update: { count: { increment: 1 } },
    select: { count: true },
  });
  return window.count <= maximum;
}
