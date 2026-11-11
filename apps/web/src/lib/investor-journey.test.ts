import { describe, expect, it } from 'vitest';
import { investorJourney } from './investor-journey';

describe('investorJourney', () => {
  const j = investorJourney();

  it('marks only the account as done; later steps wait or are locked behind earlier ones', () => {
    expect(j.steps.map((s) => [s.key, s.state])).toEqual([
      ['account', 'done'],
      ['identity', 'upcoming'],
      ['profile', 'blocked'],
      ['network', 'blocked'],
    ]);
  });

  it('tells the reader what unlocks each locked step', () => {
    for (const step of j.steps.filter((s) => s.state === 'blocked')) {
      expect(step.detail).toMatch(/^Se desbloquea/);
    }
  });

  it('links no step to a page that does not exist yet', () => {
    expect(j.steps.every((s) => s.href === undefined)).toBe(true);
  });

  it('says plainly that no investment happens, with the test environment as the only action', () => {
    expect(j.focus.title).toContain('en formación');
    expect(j.focus.body).toContain('ni se realiza ninguna inversión');
    expect(j.focus.action).toEqual({
      href: '/invest/market',
      label: 'Explorar escenarios de prueba',
    });
  });
});
