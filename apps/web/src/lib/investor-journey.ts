import type { Journey } from '@/components/journey-view';

/**
 * The investor journey while the network is being built. Only the account
 * exists today: identity checks, the investor profile and access to the
 * network wait for the regulatory route (see docs/kyb/compliance-checklist.md,
 * "Futuro onboarding de inversionistas"). Nothing here may read as an offer to
 * invest; the only action is the test environment, labeled as such.
 */
export function investorJourney(): Journey {
  return {
    steps: [
      {
        key: 'account',
        title: 'Tu cuenta y wallet',
        detail: 'Tu cuenta está creada y tu wallet está lista.',
        state: 'done',
      },
      {
        key: 'identity',
        title: 'Verificación de identidad',
        detail: 'Aún no está disponible. La activaremos antes de abrir la red.',
        state: 'upcoming',
      },
      {
        key: 'profile',
        title: 'Perfil de inversionista',
        detail:
          'Se desbloquea al verificar tu identidad. Reúne tu experiencia, el origen de tus fondos y tus límites.',
        state: 'blocked',
      },
      {
        key: 'network',
        title: 'Acceso a la red',
        detail: 'Se desbloquea con tu perfil completo y cuando esté definida la ruta regulatoria.',
        state: 'blocked',
      },
    ],
    focus: {
      step: 'identity',
      position: 2,
      title: 'La red de inversionistas está en formación',
      body: 'Hoy no presentamos startups a inversionistas ni se realiza ninguna inversión a través de Fondealo. Te avisaremos cuando abramos la verificación de identidad. Mientras tanto, puedes practicar con escenarios de prueba.',
      action: { href: '/invest/market', label: 'Explorar escenarios de prueba' },
    },
  };
}
