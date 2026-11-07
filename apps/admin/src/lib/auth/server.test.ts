import { describe, expect, it } from 'vitest';
import { rejectTrustedDevice } from './server';

describe('Admin 2FA policy', () => {
  it('rejects a client request to remember a device on every second-factor endpoint', () => {
    for (const path of ['/two-factor/verify-totp', '/two-factor/verify-backup-code']) {
      expect(() => rejectTrustedDevice(path, { trustDevice: true })).toThrowError(
        'Trusted devices are disabled',
      );
      expect(() => rejectTrustedDevice(path, { trustDevice: false })).not.toThrow();
    }
  });
});
