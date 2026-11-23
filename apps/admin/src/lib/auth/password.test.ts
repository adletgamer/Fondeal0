import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from './password';

describe('Admin password hashing', () => {
  it('uses Argon2id and rejects an incorrect password', async () => {
    const digest = await hashPassword('Synthetic-Local-QA-Password-2026!');
    expect(digest).toMatch(/^\$argon2id\$/);
    expect(
      await verifyPassword({ hash: digest, password: 'Synthetic-Local-QA-Password-2026!' }),
    ).toBe(true);
    expect(await verifyPassword({ hash: digest, password: 'incorrect-password' })).toBe(false);
  });
});
