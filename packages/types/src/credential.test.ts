import { describe, expect, it } from 'vitest';
import {
  CredentialStatus,
  credentialState,
  PassportStatus,
  type OnchainCredential,
} from './passport';

const base: OnchainCredential = {
  kind: 'KYB',
  issuer: 'GDKXQFREA76LXIH7Y2SLDTZCG65GD5QMWQQASYSZHGHDKLRESG6TY4ZG',
  dataHash: `0x${'ab'.repeat(32)}`,
  issuedAt: 1_000,
  expiresAt: 2_000,
  status: CredentialStatus.Active,
};

describe('credentialState', () => {
  it('is missing when the contract has no credential', () => {
    expect(credentialState(null, PassportStatus.Active, 1_500)).toBe('missing');
  });
  it('is valid while active, unexpired and on an active Passport', () => {
    expect(credentialState(base, PassportStatus.Active, 1_999)).toBe('valid');
  });
  it('expires at expiresAt, like the contract (expires_at > now)', () => {
    expect(credentialState(base, PassportStatus.Active, 2_000)).toBe('expired');
  });
  it('is revoked when the issuer withdrew it', () => {
    expect(
      credentialState({ ...base, status: CredentialStatus.Revoked }, PassportStatus.Active, 1_500),
    ).toBe('revoked');
  });
  it('does not hold on a frozen or revoked Passport', () => {
    expect(credentialState(base, PassportStatus.Frozen, 1_500)).toBe('suspended');
    expect(credentialState(base, PassportStatus.Revoked, 1_500)).toBe('suspended');
  });
});
