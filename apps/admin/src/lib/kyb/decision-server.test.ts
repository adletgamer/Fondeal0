import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAKER_CHECKER_MESSAGES, validateDecision } from './decision';
import { serverDecisionInput, type ServerDecisionFacts } from './decision-server';
import { REQUIRED_ITEM_IDS } from './policy';

const ownerB = {
  id: 'owner-b',
  personId: 'person-owner',
  roles: ['Owner'] as const,
  status: 'Active' as const,
};
const facts: ServerDecisionFacts = {
  actor: ownerB,
  from: 'InReview',
  preparedBy: 'owner-a',
  preparedByPersonId: 'person-owner',
};
const request = {
  kind: 'Approve' as const,
  checklist: REQUIRED_ITEM_IDS.map((itemId) => ({
    itemId,
    outcome: 'Confirmed' as const,
    source: 'official-registry' as const,
    note: '',
  })),
  reasonCodes: [],
  note: '',
};

afterEach(() => vi.unstubAllEnvs());

describe('server decision input', () => {
  it('ignores a client that tries to switch off maker-checker or swap identities', () => {
    vi.stubEnv('ADMIN_ENV', 'production');
    const tampered = {
      ...request,
      separation: 'solo',
      preparedBy: 'someone-else',
      preparedByPersonId: 'other-person',
      actor: { id: 'x', personId: 'x', roles: ['Owner'], status: 'Active' },
      env: 'testnet',
    } as typeof request;
    const input = serverDecisionInput(tampered, facts);
    expect(input.separation).toBe('enforced');
    expect(input.env).toBe('production');
    expect(input.actor).toBe(facts.actor);
    expect(input.preparedByPersonId).toBe('person-owner');
    const check = validateDecision(input);
    expect(check.ok ? [] : check.errors).toContain(MAKER_CHECKER_MESSAGES.samePerson);
  });

  it('stays enforced outside isolated local development even if solo is configured', () => {
    vi.stubEnv('ADMIN_ENV', 'testnet');
    vi.stubEnv('ADMIN_SEPARATION_OF_DUTIES', 'solo');
    vi.stubEnv('ADMIN_AUTH_ENV', 'owner-ceremony');
    expect(serverDecisionInput(request, facts).separation).toBe('enforced');
  });
});
