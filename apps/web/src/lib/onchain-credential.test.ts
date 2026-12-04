import { describe, expect, it } from 'vitest';
import { isAccountAddress, normalizeCredential } from '@fondealo/sdk/passport';

// Shape returned by `get_credential` on Testnet (contract CC5CVPZY…), decoded by scValToNative.
const raw = {
  data_hash: Uint8Array.from(
    Buffer.from('2a8f6d1dccb65db4c13a894f839a7da95e776fe4c9a5f47de2404ea4b091a19c', 'hex'),
  ),
  expires_at: 1794371672n,
  issued_at: 1793766930n,
  issuer: 'GDKXQFREA76LXIH7Y2SLDTZCG65GD5QMWQQASYSZHGHDKLRESG6TY4ZG',
  kind: 'KYB',
  status: 0,
};

describe('normalizeCredential', () => {
  it('decodes the contract struct', () => {
    expect(normalizeCredential(raw)).toEqual({
      kind: 'KYB',
      issuer: 'GDKXQFREA76LXIH7Y2SLDTZCG65GD5QMWQQASYSZHGHDKLRESG6TY4ZG',
      dataHash: '0x2a8f6d1dccb65db4c13a894f839a7da95e776fe4c9a5f47de2404ea4b091a19c',
      issuedAt: 1793766930,
      expiresAt: 1794371672,
      status: 'Active',
    });
  });
  it('accepts the variant name and rejects unknown statuses', () => {
    expect(normalizeCredential({ ...raw, status: ['Revoked'] }).status).toBe('Revoked');
    expect(() => normalizeCredential({ ...raw, status: 7 })).toThrow();
  });
});

describe('isAccountAddress', () => {
  it('accepts accounts and rejects contracts and junk', () => {
    expect(isAccountAddress('GDKXQFREA76LXIH7Y2SLDTZCG65GD5QMWQQASYSZHGHDKLRESG6TY4ZG')).toBe(true);
    expect(isAccountAddress('CC5CVPZYGX76Y47CMGCD5CYUDB4DF7ZPRSGFBKZQLHGIMUATQWJGX5OE')).toBe(
      false,
    );
    expect(isAccountAddress('GABC')).toBe(false);
  });
});
