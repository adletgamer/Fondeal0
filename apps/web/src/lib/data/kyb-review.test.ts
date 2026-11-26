import { describe, expect, it, vi } from 'vitest';

vi.mock('@fondealo/database', () => ({ prisma: {} }));
const { kybReview } = await import('./kyb');

const now = new Date('2026-11-26T15:00:00Z');
const row = (patch: Partial<Parameters<typeof kybReview>[0] & object>) => ({
  toStatus: 'InReview',
  reasonCodes: [],
  decidedAt: new Date('2026-11-25T10:00:00Z'),
  expiresAt: null,
  ...patch,
});

describe('kybReview', () => {
  it('is empty until staff record a decision', () => {
    expect(kybReview(null, now)).toBeNull();
    expect(kybReview(undefined, now)).toBeNull();
  });

  it('turns reason codes into the business-facing wording only', () => {
    const review = kybReview(
      row({ toStatus: 'NeedsInformation', reasonCodes: ['MISSING_OWNERSHIP', 'not-a-code', 7] }),
      now,
    );
    expect(review).toEqual({
      status: 'NeedsInformation',
      messages: ['Necesitamos que declares quiénes son los dueños o controlan la empresa.'],
      decidedAt: '2026-11-25T10:00:00.000Z',
    });
  });

  it('shows no reasons for an approval and marks an expired one as due for review', () => {
    expect(
      kybReview(row({ toStatus: 'Approved', reasonCodes: ['POLICY_MET'] }), now)?.messages,
    ).toEqual([]);
    expect(
      kybReview(row({ toStatus: 'Approved', expiresAt: new Date('2026-11-01T00:00:00Z') }), now)
        ?.status,
    ).toBe('ReviewDue');
  });
});
