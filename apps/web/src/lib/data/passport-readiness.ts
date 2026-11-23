import { prisma } from '@fondealo/database';
import { describeError } from '@/lib/auth/session';
import type { EvidenceRecord } from '@/lib/passport-readiness';

/**
 * Evidence metadata (kind, status, source type) for the business's latest KYB
 * submission. Never returns document contents or private storage keys.
 * Returns `[]` when the database can't be reached: the page then shows every
 * dimension as "sin evidencia", which understates rather than overstates.
 */
export async function getEvidenceRecords(address: string): Promise<EvidenceRecord[]> {
  try {
    const business = await prisma.business.findUnique({
      where: { stellarAddress: address },
      select: {
        kybSubmissions: {
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: 1,
          select: {
            evidenceReferences: { select: { kind: true, status: true, sourceType: true } },
          },
        },
      },
    });
    return business?.kybSubmissions[0]?.evidenceReferences ?? [];
  } catch (err) {
    console.error('[passport-readiness] getEvidenceRecords failed:', describeError(err));
    return [];
  }
}
