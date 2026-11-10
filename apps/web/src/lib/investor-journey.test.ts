import { describe, expect, it } from 'vitest';
import { investorJourney } from './investor-journey';

describe('investorJourney', () => {
  const j = investorJourney();

  it('marks only the account as done while the network is being built', () => {
    expect(j.steps.map((s) => [s.key, s.state])).toEqual([
      ['account', 'done'],
      ['identity', 'upcoming'],
      ['profile', 'upcoming'],
      ['network', 'upcoming'],
    ]);
  });

  it('links no step to a page that does not exist yet', () => {
    expect(j.steps.every((s) => s.href === undefined)).toBe(true);
  });

  it('says plainly that no investment happens and that test balances are not money', () => {
    expect(j.focus.title).toContain('en formación');
    expect(j.focus.body).toContain('ni se realiza ninguna inversión');
    expect(j.focus.body).toContain('no son dinero real');
    expect(j.focus.action).toEqual({
      href: '/invest/market',
      label: 'Explorar escenarios de prueba',
    });
  });
});
