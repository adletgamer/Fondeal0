import { describe, expect, it } from 'vitest';
import type { BusinessOnboardingState } from '@/lib/business-profile';
import type { KybState } from '@/lib/data/kyb';
import { businessJourney, journeyTrack } from './business-journey';

const KYB_NONE: KybState = {
  status: 'None',
  legalName: null,
  country: null,
  sector: null,
  providerRef: null,
  provider: null,
  reviewedAt: null,
  underwritingStatus: null,
  review: null,
  eligible: false,
};
const kyb = (patch: Partial<KybState>): KybState => ({ ...KYB_NONE, ...patch });

function onboarding(
  kind: BusinessOnboardingState['kind'],
  cashFlow?: 'PRE_REVENUE' | 'RECURRING_REVENUE' | 'B2B_RECEIVABLES' | 'OPERATING_REVENUE',
): BusinessOnboardingState {
  if (kind === 'UNAVAILABLE' || kind === 'NO_BUSINESS') return { kind, initial: null };
  return {
    kind,
    initial: {
      legalName: 'Andes Labs SAC',
      country: 'Perú',
      sector: 'Tecnología',
      foundedYear: 2024,
      revenueBand: null,
      identityLocked: false,
      profile: cashFlow
        ? {
            primaryCashFlowType: cashFlow,
            financingUseCase: null,
            requestedAmountBand: null,
            preferredTermBand: null,
            b2bShareBand: null,
          }
        : null,
    },
  } as BusinessOnboardingState;
}

const states = (j: ReturnType<typeof businessJourney>) => j.steps.map((s) => s.state);

describe('journeyTrack', () => {
  it('routes pre-revenue and recurring-revenue profiles to the startup track', () => {
    expect(journeyTrack(onboarding('PRE_REVENUE', 'PRE_REVENUE'))).toBe('startup');
    expect(journeyTrack(onboarding('PROFILE_COMPLETE', 'RECURRING_REVENUE'))).toBe('startup');
  });
  it('routes receivables and operating revenue to the SME track', () => {
    expect(journeyTrack(onboarding('PROFILE_COMPLETE', 'B2B_RECEIVABLES'))).toBe('sme');
    expect(journeyTrack(onboarding('PROFILE_COMPLETE', 'OPERATING_REVENUE'))).toBe('sme');
  });
  it('does not guess without a profile answer', () => {
    expect(journeyTrack(onboarding('PROFILE_INCOMPLETE'))).toBe('unknown');
    expect(journeyTrack(onboarding('UNAVAILABLE'))).toBe('unknown');
  });
});

describe('businessJourney', () => {
  it('starts a new business on its profile', () => {
    const j = businessJourney(onboarding('PROFILE_INCOMPLETE'), KYB_NONE);
    expect(states(j)).toEqual(['current', 'upcoming', 'upcoming', 'upcoming']);
    expect(j.focus).toMatchObject({ step: 'profile', position: 1 });
    expect(j.focus.action?.href).toBe('/business/onboarding');
  });

  it('moves to verification once the profile is complete', () => {
    const j = businessJourney(onboarding('PRE_REVENUE', 'PRE_REVENUE'), KYB_NONE);
    expect(states(j)).toEqual(['done', 'current', 'upcoming', 'upcoming']);
    expect(j.focus).toMatchObject({ step: 'verification', position: 2 });
    expect(j.focus.action?.href).toBe('/business/verify');
  });

  it('shows an application under review as waiting, with nothing to do', () => {
    const j = businessJourney(
      onboarding('PROFILE_COMPLETE', 'OPERATING_REVENUE'),
      kyb({ status: 'Processing', provider: 'sandbox' }),
    );
    expect(j.steps[1]!.state).toBe('waiting');
    expect(j.focus).toMatchObject({ step: 'verification', action: null });
  });

  it('puts a rejected verification ahead of an unfinished profile', () => {
    const j = businessJourney(onboarding('PROFILE_INCOMPLETE'), kyb({ status: 'Rejected' }));
    expect(j.steps[1]!.state).toBe('attention');
    expect(j.focus.step).toBe('verification');
    expect(j.focus.action?.label).toBe('Corregir y reenviar');
  });

  it('never completes verification or the Passport from a sandbox acceptance', () => {
    const j = businessJourney(
      onboarding('PROFILE_COMPLETE', 'B2B_RECEIVABLES'),
      kyb({ status: 'Accepted', provider: 'sandbox' }),
    );
    expect(states(j)).toEqual(['done', 'current', 'upcoming', 'upcoming']);
  });

  it('keeps verification open while underwriting is pending or declined', () => {
    const pending = businessJourney(
      onboarding('PROFILE_COMPLETE', 'B2B_RECEIVABLES'),
      kyb({ status: 'Accepted', provider: 'manual' }),
    );
    expect(pending.steps[1]!.state).toBe('waiting');
    const declined = businessJourney(
      onboarding('PROFILE_COMPLETE', 'B2B_RECEIVABLES'),
      kyb({ status: 'Accepted', provider: 'manual', underwritingStatus: 'Declined' }),
    );
    expect(declined.steps[1]!.state).toBe('attention');
    expect(declined.steps[2]!.state).toBe('upcoming');
  });

  it('flags an unreachable status instead of claiming progress', () => {
    const j = businessJourney(onboarding('PROFILE_COMPLETE', 'B2B_RECEIVABLES'), null);
    expect(j.steps[1]!.state).toBe('attention');
    expect(j.focus.action?.label).toBe('Reintentar');
  });

  it('sends a verified SME to prepare a request', () => {
    const j = businessJourney(
      onboarding('PROFILE_COMPLETE', 'OPERATING_REVENUE'),
      kyb({ status: 'Accepted', provider: 'manual', eligible: true }),
    );
    expect(states(j)).toEqual(['done', 'done', 'done', 'current']);
    expect(j.focus).toMatchObject({ step: 'next', position: 4 });
    expect(j.focus.action?.href).toBe('/business/new');
    expect(j.focus.body).toContain('no dinero real');
  });

  it('sends a verified startup to its Passport and is honest about the investor network', () => {
    const j = businessJourney(
      onboarding('PRE_REVENUE', 'PRE_REVENUE'),
      kyb({ status: 'Accepted', provider: 'manual', eligible: true }),
    );
    expect(j.track).toBe('startup');
    expect(j.focus.action?.href).toBe('/business/passport');
    expect(j.focus.body).toContain('en formación');
    expect(j.steps[3]!.href).toBe('/business/passport');
  });

  it('asks a verified business without a profile to finish it first', () => {
    const j = businessJourney(
      onboarding('PROFILE_INCOMPLETE'),
      kyb({ status: 'Accepted', provider: 'manual', eligible: true }),
    );
    expect(j.focus.step).toBe('profile');
  });
});
