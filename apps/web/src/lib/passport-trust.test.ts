import { describe, expect, it } from 'vitest';
import { KybStatus, PassportStatus } from '@fondealo/types';
import { passportTrustCopy } from './passport-trust';

describe('Passport trust copy', () => {
  it('never presents a synthetic accepted Passport as verified', () => {
    const copy = passportTrustCopy('demo', KybStatus.Accepted, PassportStatus.Active);
    expect(copy.statusLabel).toBe('Ejemplo · sin verificar');
    expect(copy.recordLabel).toBe('Ejemplo sintético');
    expect(copy.detail).toContain('No hay revisión KYB');
  });

  it('distinguishes an on-chain claim from independent KYB evidence', () => {
    const copy = passportTrustCopy('chain', KybStatus.Accepted, PassportStatus.Active);
    expect(copy.recordLabel).toContain('Testnet');
    expect(copy.statusLabel).toBe('Aceptación KYB registrada');
    expect(copy.detail).toContain('no prueba');
  });

  it('keeps pending and revoked states visible on stored records', () => {
    expect(
      passportTrustCopy('database', KybStatus.Processing, PassportStatus.Active).statusLabel,
    ).toBe('KYB pendiente');
    expect(
      passportTrustCopy('database', KybStatus.Accepted, PassportStatus.Revoked).statusLabel,
    ).toBe('Pasaporte revocado');
  });
});
