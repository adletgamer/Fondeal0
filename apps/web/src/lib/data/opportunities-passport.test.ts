import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ findProjection: vi.fn() }));

vi.mock('@fondealo/sdk', () => ({
  PassportClient: class {
    constructor() {
      throw new Error('No Testnet contract configured');
    }
  },
  EscrowClient: class {},
}));
vi.mock('@fondealo/database', () => ({
  prisma: { passportProjection: { findFirst: state.findProjection } },
}));

const { getBorrowerPassport } = await import('./opportunities');

beforeEach(() => state.findProjection.mockReset());

describe('Passport provenance', () => {
  it('does not attach a fictional Passport to an unknown real business', async () => {
    state.findProjection.mockResolvedValue(null);
    expect(await getBorrowerPassport('GREALBUSINESS')).toEqual({
      source: 'unavailable',
      passport: null,
    });
  });

  it('keeps the named fictional opportunity explicitly synthetic', async () => {
    state.findProjection.mockResolvedValue(null);
    const result = await getBorrowerPassport('GBODEGA…LIMA');
    expect(result.source).toBe('demo');
    expect(result.passport?.business).toBe('GBODEGA…LIMA');
  });
});
