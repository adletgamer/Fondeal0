import { describe, expect, it } from 'vitest';
import { isCrossOriginMutation } from './csrf';

const base = {
  method: 'POST',
  pathname: '/staff',
  origin: 'https://admin.example.com',
  host: 'admin.example.com',
  forwardedHost: null as string | null,
};

describe('isCrossOriginMutation', () => {
  it('allows a same-origin POST', () => {
    expect(isCrossOriginMutation(base)).toBe(false);
  });

  it('rejects a POST from another origin', () => {
    expect(isCrossOriginMutation({ ...base, origin: 'https://evil.example' })).toBe(true);
  });

  it('rejects the opaque null origin and malformed origins', () => {
    expect(isCrossOriginMutation({ ...base, origin: 'null' })).toBe(true);
    expect(isCrossOriginMutation({ ...base, origin: 'not a url' })).toBe(true);
  });

  it('rejects a same-hostname origin on another port', () => {
    expect(
      isCrossOriginMutation({ ...base, host: 'localhost:3001', origin: 'http://localhost:4000' }),
    ).toBe(true);
  });

  it('prefers the forwarded host and uses only its first value', () => {
    const forwarded = { ...base, host: 'internal.vercel', forwardedHost: 'admin.example.com' };
    expect(isCrossOriginMutation(forwarded)).toBe(false);
    expect(
      isCrossOriginMutation({ ...forwarded, forwardedHost: 'evil.example, admin.example.com' }),
    ).toBe(true);
  });

  it('ignores safe methods and API routes that validate their own origin', () => {
    const foreign = { ...base, origin: 'https://evil.example' };
    expect(isCrossOriginMutation({ ...foreign, method: 'GET' })).toBe(false);
    expect(isCrossOriginMutation({ ...foreign, pathname: '/api/admin-activation' })).toBe(false);
  });

  it('lets through requests without an Origin header (no browser, no ambient cookie)', () => {
    expect(isCrossOriginMutation({ ...base, origin: null })).toBe(false);
  });

  it('fails closed when no host can be determined', () => {
    expect(isCrossOriginMutation({ ...base, host: null })).toBe(true);
  });
});
