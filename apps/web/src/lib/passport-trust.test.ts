import { describe, expect, it } from 'vitest';
import { KybStatus, PassportStatus } from '@fondealo/types';
import { passportTrustCopy } from './passport-trust';

describe('Passport trust copy', () => {
  it('never presents a synthetic accepted Passport as verified', () => {
    const copy = passportTrustCopy('demo', KybStatus.Accepted, PassportStatus.Active);
    expect(copy.statusLabel).toBe('Sample · not verified');
    expect(copy.recordLabel).toBe('Synthetic example');
    expect(copy.detail).toContain('No KYB review');
  });

  it('distinguishes an on-chain claim from independent KYB evidence', () => {
    const copy = passportTrustCopy('chain', KybStatus.Accepted, PassportStatus.Active);
    expect(copy.recordLabel).toContain('Testnet');
    expect(copy.statusLabel).toBe('KYB acceptance recorded');
    expect(copy.detail).toContain('does not prove');
  });

  it('keeps pending and revoked states visible on stored records', () => {
    expect(
      passportTrustCopy('database', KybStatus.Processing, PassportStatus.Active).statusLabel,
    ).toBe('KYB pending');
    expect(
      passportTrustCopy('database', KybStatus.Accepted, PassportStatus.Revoked).statusLabel,
    ).toBe('Passport revoked');
  });
});
