import { describe, expect, it } from 'vitest';
import { KybStatus } from '@fondealo/types';
import { buildPassportReadiness, type ReadinessInput } from './passport-readiness';

const base: ReadinessInput = {
  profile: null,
  source: 'chain',
  kybStatus: KybStatus.Accepted,
  kybProvider: 'sandbox',
  evidence: [
    { kind: 'registration', status: 'Declared', sourceType: 'self-declared' },
    { kind: 'tax-id', status: 'Declared', sourceType: 'self-declared' },
  ],
  loansTotal: 3,
  loansRepaid: 3,
};

const dim = (r: ReturnType<typeof buildPassportReadiness>, id: string) =>
  r.dimensions.find((d) => d.id === id)!;

describe('Passport readiness', () => {
  it('keeps self-declared evidence at the declared level', () => {
    const r = buildPassportReadiness(base);
    expect(dim(r, 'identity').strongest).toBe('declared');
    expect(dim(r, 'compliance').strongest).toBe('declared');
  });

  it('never treats the sandbox KYB check as evidence', () => {
    const r = buildPassportReadiness({ ...base, evidence: [] });
    const kyb = dim(r, 'identity').items.find((i) => i.label.startsWith('Revisión KYB'))!;
    expect(kyb.level).toBeNull();
    expect(kyb.note).toContain('solo revisa el formato');
    expect(dim(r, 'identity').strongest).toBeNull();
  });

  it('counts repayments as on-chain behaviour only when read from the chain', () => {
    expect(dim(buildPassportReadiness(base), 'operations').strongest).toBe('onchain_behavior');
    expect(
      dim(buildPassportReadiness({ ...base, source: 'database' }), 'operations').strongest,
    ).toBeNull();
  });

  it('gives sample data no provenance at all', () => {
    const r = buildPassportReadiness({ ...base, source: 'demo' });
    expect(r.dimensionsWithEvidence).toBe(0);
  });

  it('starts the roadmap with the profile when it is unknown', () => {
    const r = buildPassportReadiness(base);
    expect(r.roadmap[0]!.dimension).toBe('Perfil');
    expect(r.roadmap.length).toBeLessThanOrEqual(5);
    const known = buildPassportReadiness({ ...base, profile: 'mype' });
    expect(known.roadmap[0]!.dimension).not.toBe('Perfil');
    expect(dim(known, 'compliance').gaps[0]).toContain('SUNAT');
  });
});
