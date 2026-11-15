import { describe, expect, it, vi } from 'vitest';
import { addAnalyticsSink, sanitizeParams, track } from './analytics';
import { attributionFromUrl, cleanAttribution, cleanPath, cleanUtm, UTM_MAX } from './attribution';

describe('attribution', () => {
  it('reads the five UTM parameters and the landing path', () => {
    expect(
      attributionFromUrl(
        '?utm_source=linkedin&utm_medium=organic&utm_campaign=brc_launch&utm_content=startup_carousel_01&utm_term=mype%20peru',
        '/diagnostico-empresarial',
      ),
    ).toEqual({
      utmSource: 'linkedin',
      utmMedium: 'organic',
      utmCampaign: 'brc_launch',
      utmContent: 'startup_carousel_01',
      utmTerm: 'mype peru',
      landingPath: '/diagnostico-empresarial',
    });
  });

  it('leaves missing parameters empty', () => {
    expect(attributionFromUrl('', '/diagnostico-empresarial').utmSource).toBeNull();
  });

  it.each([
    'x'.repeat(UTM_MAX + 1),
    'ana@startup.pe',
    '<script>alert(1)</script>',
    'a\u0000b',
    '   ',
    42,
  ])('drops an unsafe or oversized label (%#)', (value) => {
    expect(cleanUtm(value)).toBeNull();
  });

  it('keeps only a bare path', () => {
    expect(cleanPath('/diagnostico-empresarial')).toBe('/diagnostico-empresarial');
    expect(cleanPath('https://evil.example/x')).toBeNull();
    expect(cleanPath('//evil.example')).toBeNull();
    expect(cleanPath('/x?email=a@b.pe')).toBeNull();
  });

  it('re-validates everything on the server', () => {
    expect(
      cleanAttribution({ utmSource: 'meta', utmCampaign: 'a@b.pe', landingPath: '/x#y' }),
    ).toEqual({
      utmSource: 'meta',
      utmMedium: null,
      utmCampaign: null,
      utmContent: null,
      utmTerm: null,
      landingPath: null,
    });
  });
});

describe('analytics', () => {
  it('sends only whitelisted categorical parameters', () => {
    expect(
      sanitizeParams({
        segment: 'Startup',
        band: 'Consolidating',
        utm_source: 'ana@startup.pe',
        // @ts-expect-error: personal data is not an allowed parameter
        email: 'ana@startup.pe',
      }),
    ).toEqual({ segment: 'Startup', band: 'Consolidating' });
  });

  it('delivers events to registered sinks and survives a broken one', () => {
    const sink = vi.fn();
    const removeBroken = addAnalyticsSink(() => {
      throw new Error('boom');
    });
    const remove = addAnalyticsSink(sink);
    expect(() => track('readiness_started', { segment: 'Business' })).not.toThrow();
    expect(sink).toHaveBeenCalledWith('readiness_started', { segment: 'Business' });
    remove();
    removeBroken();
    track('readiness_view');
    expect(sink).toHaveBeenCalledTimes(1);
  });
});
