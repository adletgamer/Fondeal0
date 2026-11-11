import type { BusinessOnboardingState } from '@/lib/business-profile';
import { applicationStatus, type ApplicationStatus } from '@/lib/application-status';
import type { KybState } from '@/lib/data/kyb';

/**
 * The route a business follows after verification. Derived from the cash-flow
 * answer in its profile; it only changes the copy of the last step, never
 * what the business is allowed to do.
 */
export type JourneyTrack = 'startup' | 'sme' | 'unknown';
export type JourneyStepKey = 'profile' | 'verification' | 'passport' | 'next';
/** `waiting` = Fondealo has the ball; `attention` = the business must fix something. */
export type JourneyStepState =
  | 'done'
  | 'current'
  | 'waiting'
  | 'attention'
  /** Needs an earlier step first; its detail says which. */
  | 'blocked'
  | 'upcoming';

export interface JourneyStep {
  key: JourneyStepKey;
  title: string;
  detail: string;
  state: JourneyStepState;
  href: string;
}

export interface JourneyFocus {
  step: JourneyStepKey;
  /** 1-based position, shown as "Paso n de 4". */
  position: number;
  title: string;
  body: string;
  action: { href: string; label: string } | null;
}

export interface BusinessJourney {
  track: JourneyTrack;
  steps: JourneyStep[];
  /** The one thing to look at now. Every journey has one. */
  focus: JourneyFocus;
}

export function journeyTrack(onboarding: BusinessOnboardingState): JourneyTrack {
  const cashFlow = onboarding.initial?.profile?.primaryCashFlowType;
  if (!cashFlow) return 'unknown';
  return cashFlow === 'PRE_REVENUE' || cashFlow === 'RECURRING_REVENUE' ? 'startup' : 'sme';
}

const VERIFICATION_STATE: Record<ApplicationStatus['kind'], JourneyStepState> = {
  unavailable: 'attention',
  none: 'current',
  processing: 'waiting',
  rejected: 'attention',
  simulated: 'current',
  'identity-verified': 'waiting',
  'risk-declined': 'attention',
  verified: 'done',
};

const NEXT_STEP: Record<JourneyTrack, { title: string; detail: string }> = {
  startup: {
    title: 'Prepara tu ronda',
    detail: 'Comparte tu Pasaporte con quienes evalúan tu startup.',
  },
  sme: {
    title: 'Arma tu solicitud',
    detail: 'Usa tu Pasaporte para preparar una solicitud de financiamiento.',
  },
  unknown: {
    title: 'Tu siguiente paso',
    detail: 'Depende de tu perfil: preparar una ronda o una solicitud de financiamiento.',
  },
};

/**
 * Maps what Fondealo knows about a business to a four-step journey and the
 * single step to focus on. Pure and exhaustively tested: it never treats a
 * sandbox or in-review result as done — only `kyb.eligible` completes
 * verification and the Passport.
 */
export function businessJourney(
  onboarding: BusinessOnboardingState,
  kyb: KybState | null,
): BusinessJourney {
  const track = journeyTrack(onboarding);
  const status = applicationStatus(kyb);
  const profileDone = onboarding.kind === 'PROFILE_COMPLETE' || onboarding.kind === 'PRE_REVENUE';
  const verified = status.kind === 'verified';

  const profile: JourneyStep = {
    key: 'profile',
    title: 'Perfil de tu empresa',
    detail: profileDone
      ? 'Completado. Puedes revisarlo cuando quieras.'
      : onboarding.kind === 'UNAVAILABLE'
        ? 'No pudimos cargar tu perfil por ahora.'
        : 'Cuéntanos a qué se dedica tu empresa y cómo genera ingresos.',
    state: profileDone ? 'done' : onboarding.kind === 'UNAVAILABLE' ? 'attention' : 'current',
    href: '/business/onboarding',
  };
  const verification: JourneyStep = {
    key: 'verification',
    title: 'Verificación',
    detail: status.title,
    state: VERIFICATION_STATE[status.kind],
    href: '/business/verify',
  };
  const passport: JourneyStep = {
    key: 'passport',
    title: 'Pasaporte',
    detail: verified
      ? 'Activo. Es tu historial verificable para compartir.'
      : 'Se emite cuando terminamos de verificar tu empresa.',
    state: verified ? 'done' : 'upcoming',
    href: '/business/passport',
  };
  const next: JourneyStep = {
    key: 'next',
    ...NEXT_STEP[track],
    state: verified ? 'current' : 'upcoming',
    href: track === 'sme' ? '/business/new' : '/business/passport',
  };
  const all = [profile, verification, passport, next];
  const focus = focusFor(all, status, track);
  // Only the focused step says "your turn"; another open step waits its turn.
  const steps = all.map((s) =>
    s.state === 'current' && s.key !== focus.step ? { ...s, state: 'upcoming' as const } : s,
  );

  return { track, steps, focus };
}

function focusFor(
  steps: JourneyStep[],
  status: ApplicationStatus,
  track: JourneyTrack,
): JourneyFocus {
  // The first step that is not done is the one that matters. Verification can
  // run before the profile is finished, so a verification that needs the
  // business's attention outranks an unfinished profile.
  const verification = steps[1]!;
  const firstOpen =
    verification.state === 'attention'
      ? verification
      : (steps.find((s) => s.state !== 'done') ?? steps[3]!);
  const position = steps.indexOf(firstOpen) + 1;

  switch (firstOpen.key) {
    case 'profile':
      return {
        step: 'profile',
        position,
        title:
          firstOpen.state === 'attention'
            ? 'No pudimos cargar tu perfil'
            : 'Empieza por el perfil de tu empresa',
        body:
          firstOpen.state === 'attention'
            ? 'Tus datos no se perdieron. Vuelve a intentarlo en unos minutos.'
            : 'Son cinco pasos cortos sobre tu empresa y cómo genera ingresos. Con eso sabemos qué evidencia pedirte y qué ruta te conviene.',
        action:
          firstOpen.state === 'attention'
            ? null
            : { href: firstOpen.href, label: 'Completar perfil' },
      };
    case 'verification':
      return {
        step: 'verification',
        position,
        title: status.title,
        body: status.body,
        action: status.action,
      };
    case 'passport':
    case 'next':
      return track === 'sme'
        ? {
            step: 'next',
            position: 4,
            title: 'Tu Pasaporte está activo',
            body: 'Ya puedes preparar una solicitud de financiamiento en el entorno de prueba. Los saldos son de prueba, no dinero real, y cada financiador decide por su cuenta.',
            action: { href: '/business/new', label: 'Preparar solicitud' },
          }
        : {
            step: 'next',
            position: 4,
            title: 'Tu Pasaporte está activo',
            body: 'Compártelo con quienes evalúan tu startup. La red de inversionistas de Fondealo está en formación: hoy no presentamos startups a inversionistas.',
            action: { href: '/business/passport', label: 'Ver mi Pasaporte' },
          };
  }
}
