/**
 * Landing copy in Spanish (default, `/`) and English (`/en`). Kept apart from
 * layout so the banned-claims test reads every string in one place. Rules:
 * docs/strategy/2026-10-20-landing-refactor-plan.md §4 and the vocabulary in
 * docs/brand/identity.md §2 — Fondealo helps prepare and share; it never
 * presents, selects or recommends companies, and never offers investment,
 * returns or approval. Say "verificada" only where a named source checked it.
 */

export type Locale = 'es' | 'en';
/** The five dimensions of the passport (ADR-0013). */
export type LayerId = 'identity' | 'compliance' | 'financial' | 'operations' | 'growth';
/** Levels of backing, weakest first (ADR-0013), plus "no data yet". */
export type Level = 'declared' | 'document' | 'source' | 'third_party' | 'recorded';
export type SignalState = Level | 'pending';
export type RecipientId = 'fund' | 'lender' | 'accelerator';
export type ProfileId = 'mype' | 'startup';

export const LEVELS: Level[] = ['declared', 'document', 'source', 'third_party', 'recorded'];

interface Signal {
  name: string;
  state: SignalState;
}

export interface LandingContent {
  lang: string;
  skip: string;
  nav: { href: string; label: string }[];
  header: {
    home: string;
    haveAccount: string;
    join: string;
    switchLabel: string;
    switchHref: string;
    switchLang: Locale;
    switchAria: string;
    navAria: string;
    menu: string;
    menuClose: string;
  };
  hero: {
    eyebrow: string;
    lines: [string, string];
    lead: string;
    cta: string;
    secondary: string;
    disclaimer: string;
    sceneLabel: string;
    pause: string;
    play: string;
    layers: [string, string, string];
  };
  how: {
    heading: string;
    steps: { title: string; text: string }[];
  };
  signals: {
    heading: string;
    lead: string;
    sample: string;
    company: string;
    passportTitle: string;
    layersAria: string;
    states: Record<SignalState, string>;
    missing: (gap: string) => string;
    scaleTitle: string;
    scale: Record<Level, string>;
    pendingRule: string;
    layers: {
      id: LayerId;
      label: string;
      icon: 'identity' | 'documents' | 'reputation' | 'activity' | 'accelerator';
      items: Signal[];
      gap: string;
    }[];
  };
  profiles: {
    heading: string;
    lead: string;
    weighs: string;
    items: { id: ProfileId; title: string; goal: string; points: string[] }[];
  };
  access: {
    heading: string;
    lead: string;
    sample: string;
    company: string;
    recipientsAria: string;
    layersAria: string;
    layerLabels: Record<LayerId, string>;
    recipients: {
      id: RecipientId;
      name: string;
      kind: string;
      icon: 'funder' | 'payments' | 'accelerator';
    }[];
    receives: (name: string, layers: string) => string;
    receivesNothing: (name: string) => string;
    revoke: string;
    revoked: (name: string) => string;
    hint: string;
    partners: string;
    network: string;
  };
  trust: {
    heading: string;
    todayTitle: string;
    today: { part: string; state: string; live: boolean }[];
    notTitle: string;
    notItems: string[];
    stellar: string;
    privacy: string;
  };
  faq: { heading: string; items: { q: string; a: string }[] };
  cta: { heading: [string, string]; text: string };
  footer: {
    what: string;
    aria: string;
    code: string;
    codeSr: string;
    haveAccount: string;
    rights: string;
  };
}

const es: LandingContent = {
  lang: 'es-PE',
  skip: 'Saltar al contenido',
  nav: [
    { href: '#como', label: 'Cómo funciona' },
    { href: '#senales', label: 'Dimensiones' },
    { href: '#perfiles', label: 'Perfiles' },
    { href: '#estado', label: 'Estado' },
    { href: '#preguntas', label: 'Preguntas' },
  ],
  header: {
    home: 'Fondealo, inicio',
    haveAccount: 'Ya tengo cuenta',
    join: 'Reservar',
    switchLabel: 'EN',
    switchHref: '/en',
    switchLang: 'en',
    switchAria: 'Read this page in English',
    navAria: 'Navegación principal',
    menu: 'Abrir menú',
    menuClose: 'Cerrar menú',
  },
  hero: {
    eyebrow: 'Fondealo · Infraestructura de confianza',
    lines: ['Tu empresa ya tiene una historia.', 'Hazla verificable.'],
    lead: 'Ordena tu empresa en cinco dimensiones: mira cuánto respalda cada dato y qué te falta para financiarte. Después podrás compartirlo solo con quien elijas.',
    cta: 'Reservar mi pasaporte',
    secondary: 'Cómo funciona',
    disclaimer:
      'Acceso anticipado gratuito. Fondealo no presta, no invierte ni intermedia inversiones.',
    sceneLabel:
      'Ilustración de ejemplo: un pasaporte de empresa que se separa en sus capas (identidad, actividad y reputación financiera) y envía señales a la red.',
    pause: 'Pausar animación',
    play: 'Reanudar animación',
    layers: ['Identidad', 'Actividad', 'Reputación financiera'],
  },
  how: {
    heading: 'Cómo funciona.',
    steps: [
      {
        title: 'Registra tu empresa',
        text: 'Dinos si es MYPE o startup y carga lo que ya tienes.',
      },
      {
        title: 'Mira qué la respalda',
        text: 'Cada dato muestra su respaldo: declararlo no es lo mismo que comprobarlo.',
      },
      {
        title: 'Sigue tu hoja de ruta',
        text: 'Ves qué falta y en qué orden resolverlo. Compartir con financiadores llegará después.',
      },
    ],
  },
  signals: {
    heading: 'Cinco dimensiones. Cada dato con su respaldo.',
    lead: 'Cada financiador te pide lo mismo en otro formato. Aquí tus datos son señales de confianza, cada una con su respaldo, y lo que falta es tu siguiente paso.',
    sample: 'Ejemplo',
    company: 'Kallpa Labs SAC',
    passportTitle: 'Pasaporte de empresa',
    layersAria: 'Dimensión del pasaporte',
    states: {
      declared: 'Declarado',
      document: 'Documento',
      source: 'En la fuente',
      third_party: 'Por un tercero',
      recorded: 'Registrado',
      pending: 'Pendiente',
    },
    missing: (gap) => `Falta: ${gap}`,
    scaleTitle: 'Niveles de respaldo, de menor a mayor',
    scale: {
      declared: 'Declarado por la empresa',
      document: 'Documento adjunto',
      source: 'Comprobado en la fuente',
      third_party: 'Certificado por un tercero',
      recorded: 'Historial de pagos registrado',
    },
    pendingRule: 'Pendiente: todavía no hay dato.',
    layers: [
      {
        id: 'identity',
        label: 'Identidad',
        icon: 'identity',
        items: [
          { name: 'Constitución de la empresa', state: 'document' },
          { name: 'Representante legal', state: 'declared' },
          { name: 'Beneficiarios finales', state: 'pending' },
        ],
        gap: 'partida comprobada en el registro público',
      },
      {
        id: 'compliance',
        label: 'Cumplimiento',
        icon: 'documents',
        items: [
          { name: 'Ficha RUC', state: 'document' },
          { name: 'Situación tributaria', state: 'pending' },
        ],
        gap: 'estado consultado en la administración tributaria',
      },
      {
        id: 'financial',
        label: 'Finanzas',
        icon: 'reputation',
        items: [
          { name: 'Ventas de los últimos 12 meses', state: 'declared' },
          { name: 'Estados financieros', state: 'document' },
          { name: 'Deuda en el sistema financiero', state: 'pending' },
        ],
        gap: 'deuda reportada, con tu permiso',
      },
      {
        id: 'operations',
        label: 'Operación',
        icon: 'activity',
        items: [
          { name: 'Facturas emitidas', state: 'document' },
          { name: 'Clientes principales', state: 'declared' },
        ],
        gap: 'facturación de 12 meses comprobada',
      },
      {
        id: 'growth',
        label: 'Crecimiento',
        icon: 'accelerator',
        items: [
          { name: 'Uso de los fondos', state: 'declared' },
          { name: 'Plan a 12 meses', state: 'pending' },
        ],
        gap: 'plan a 12 meses',
      },
    ],
  },
  profiles: {
    heading: 'MYPE o startup: no se miden igual.',
    lead: 'Eliges tu perfil al registrarte y cambian las preguntas.',
    weighs: 'Lo que más pesa',
    items: [
      {
        id: 'mype',
        title: 'MYPE',
        goal: 'Para crédito, factoring o capital de trabajo.',
        points: [
          'Ventas y facturación estables',
          'Al día con la administración tributaria',
          'Deuda en el sistema financiero',
        ],
      },
      {
        id: 'startup',
        title: 'Startup',
        goal: 'Para una ronda, un fondo concursable o una aceleradora.',
        points: [
          'Socios, participaciones y propiedad intelectual',
          'Ingresos recurrentes y crecimiento',
          'Gasto mensual y meses de caja',
        ],
      },
    ],
  },
  access: {
    heading: 'Tú decides quién ve qué.',
    lead: 'Así funcionará el acceso con permiso: cada financiador ve solo las dimensiones que le das, y puedes retirarlo. Aún no está disponible.',
    sample: 'Ejemplo',
    company: 'Tu empresa',
    recipientsAria: 'A quién compartir',
    layersAria: 'Qué ve',
    layerLabels: {
      identity: 'Identidad',
      compliance: 'Cumplimiento',
      financial: 'Finanzas',
      operations: 'Operación',
      growth: 'Crecimiento',
    },
    recipients: [
      { id: 'fund', name: 'Fondo de ejemplo', kind: 'Fondo', icon: 'funder' },
      { id: 'lender', name: 'Financiera de ejemplo', kind: 'Financiera', icon: 'payments' },
      {
        id: 'accelerator',
        name: 'Aceleradora de ejemplo',
        kind: 'Aceleradora',
        icon: 'accelerator',
      },
    ],
    receives: (name, layers) => `${name} recibe: ${layers}.`,
    receivesNothing: (name) => `${name} aún no recibe nada.`,
    revoke: 'Retirar todo el acceso',
    revoked: (name) => `Acceso retirado para ${name}.`,
    hint: 'Prueba a activar dimensiones.',
    partners: 'Fondos, financieras y aceleradoras de ejemplo. Aún no hay socios firmados.',
    network: 'Red de financiamiento',
  },
  trust: {
    heading: 'Qué es real hoy.',
    todayTitle: 'Hoy',
    today: [
      { part: 'Cuenta y registro de empresa', state: 'Versión de prueba', live: true },
      { part: 'Revisión de los datos', state: 'Solo revisa el formato', live: true },
      { part: 'Compartir con terceros y red de financiamiento', state: 'Planeado', live: false },
    ],
    notTitle: 'Lo que Fondealo no hace',
    notItems: [
      'No presta dinero.',
      'No invierte ni intermedia inversiones.',
      'No garantiza que recibas financiamiento.',
      'No publica ni recomienda empresas.',
      'No vende tus datos.',
    ],
    stellar: 'Construido sobre Stellar · piloto',
    privacy: 'Tus datos personales y tributarios no se publican en ninguna red ni blockchain.',
  },
  faq: {
    heading: 'Preguntas',
    items: [
      {
        q: '¿Cuánto cuesta y cuándo abre?',
        a: 'El acceso anticipado es gratuito. Todavía no hay fecha: te escribiremos cuando abramos el acceso para tu tipo de empresa.',
      },
      {
        q: '¿Mi empresa queda verificada al registrarse?',
        a: 'No. Hoy la verificación funciona en modo de prueba y solo revisa el formato de los datos. Verificar tu empresa tampoco significa que recibirás financiamiento.',
      },
      {
        q: '¿Fondealo me consigue financiamiento?',
        a: 'No. Fondealo no presta ni recomienda empresas. Tú eliges con quién compartes tu pasaporte; quien financia decide por su cuenta.',
      },
      {
        q: '¿Necesito una billetera o criptomonedas?',
        a: 'No. Entras con tu correo y no necesitas billetera, extensión ni frase semilla.',
      },
    ],
  },
  cta: {
    heading: ['Reserva tu', 'pasaporte.'],
    text: 'Te escribiremos cuando abramos el acceso para tu tipo de empresa. Sin spam: puedes salir cuando quieras.',
  },
  footer: {
    what: 'Fondealo · pasaporte de empresa para startups y MYPE',
    aria: 'Enlaces del pie',
    code: 'Código',
    codeSr: ' (GitHub, en inglés, abre en una pestaña nueva)',
    haveAccount: 'Ya tengo cuenta',
    rights: '© 2026 Fondealo · Versión de prueba',
  },
};

const en: LandingContent = {
  lang: 'en',
  skip: 'Skip to content',
  nav: [
    { href: '#como', label: 'How it works' },
    { href: '#senales', label: 'Dimensions' },
    { href: '#perfiles', label: 'Profiles' },
    { href: '#estado', label: 'Status' },
    { href: '#preguntas', label: 'Questions' },
  ],
  header: {
    home: 'Fondealo, home',
    haveAccount: 'I have an account',
    join: 'Reserve',
    switchLabel: 'ES',
    switchHref: '/',
    switchLang: 'es',
    switchAria: 'Leer esta página en español',
    navAria: 'Main navigation',
    menu: 'Open menu',
    menuClose: 'Close menu',
  },
  hero: {
    eyebrow: 'Fondealo · Trust infrastructure',
    lines: ['Your company already has a story.', 'Make it verifiable.'],
    lead: 'Organise your company into five dimensions: see how well each fact is backed and what you still need to get financed. Later, share it only with the people you choose.',
    cta: 'Reserve my passport',
    secondary: 'How it works',
    disclaimer: 'Free early access. Fondealo does not lend, invest or intermediate investments.',
    sceneLabel:
      'Sample illustration: a company passport separating into its layers (identity, activity and financial reputation) and sending signals to the network.',
    pause: 'Pause animation',
    play: 'Resume animation',
    layers: ['Identity', 'Activity', 'Financial reputation'],
  },
  how: {
    heading: 'How it works.',
    steps: [
      {
        title: 'Sign up your company',
        text: 'Tell us whether it is a small business or a startup and add what you have.',
      },
      {
        title: 'See what backs it',
        text: 'Each fact shows its backing: saying it is not the same as checking it.',
      },
      {
        title: 'Follow your roadmap',
        text: 'See what is missing and in what order to fix it. Sharing with funders comes later.',
      },
    ],
  },
  signals: {
    heading: 'Five dimensions. Every fact with its backing.',
    lead: 'Every funder asks for the same things in a different format. Here your facts are trust signals, each with its backing, and what is missing is your next step.',
    sample: 'Sample',
    company: 'Kallpa Labs SAC',
    passportTitle: 'Company passport',
    layersAria: 'Passport dimension',
    states: {
      declared: 'Declared',
      document: 'Document',
      source: 'At the source',
      third_party: 'By a third party',
      recorded: 'Recorded',
      pending: 'Pending',
    },
    missing: (gap) => `Missing: ${gap}`,
    scaleTitle: 'Levels of backing, weakest first',
    scale: {
      declared: 'Declared by the company',
      document: 'Document attached',
      source: 'Checked at the source',
      third_party: 'Certified by a third party',
      recorded: 'Recorded repayment history',
    },
    pendingRule: 'Pending: there is no data yet.',
    layers: [
      {
        id: 'identity',
        label: 'Identity',
        icon: 'identity',
        items: [
          { name: 'Incorporation', state: 'document' },
          { name: 'Legal representative', state: 'declared' },
          { name: 'Beneficial owners', state: 'pending' },
        ],
        gap: 'entry checked at the public registry',
      },
      {
        id: 'compliance',
        label: 'Compliance',
        icon: 'documents',
        items: [
          { name: 'Tax registration (RUC)', state: 'document' },
          { name: 'Tax standing', state: 'pending' },
        ],
        gap: 'standing checked with the tax authority',
      },
      {
        id: 'financial',
        label: 'Finances',
        icon: 'reputation',
        items: [
          { name: 'Sales, last 12 months', state: 'declared' },
          { name: 'Financial statements', state: 'document' },
          { name: 'Debt in the financial system', state: 'pending' },
        ],
        gap: 'reported debt, with your permission',
      },
      {
        id: 'operations',
        label: 'Operations',
        icon: 'activity',
        items: [
          { name: 'Invoices issued', state: 'document' },
          { name: 'Main customers', state: 'declared' },
        ],
        gap: '12 months of invoicing, checked',
      },
      {
        id: 'growth',
        label: 'Growth',
        icon: 'accelerator',
        items: [
          { name: 'Use of funds', state: 'declared' },
          { name: '12-month plan', state: 'pending' },
        ],
        gap: '12-month plan',
      },
    ],
  },
  profiles: {
    heading: 'Small business or startup: measured differently.',
    lead: 'You pick your profile when you sign up, and the questions change.',
    weighs: 'What matters most',
    items: [
      {
        id: 'mype',
        title: 'Small business',
        goal: 'For credit, factoring or working capital.',
        points: [
          'Steady sales and invoicing',
          'Up to date with the tax authority',
          'Debt in the financial system',
        ],
      },
      {
        id: 'startup',
        title: 'Startup',
        goal: 'For a funding round, a grant or an accelerator.',
        points: [
          'Founders, ownership and intellectual property',
          'Recurring revenue and growth',
          'Monthly spend and months of runway',
        ],
      },
    ],
  },
  access: {
    heading: 'You decide who sees what.',
    lead: 'How permissioned access will work: each funder sees only the dimensions you give them, and you can withdraw it. Not available yet.',
    sample: 'Sample',
    company: 'Your company',
    recipientsAria: 'Who to share with',
    layersAria: 'What they see',
    layerLabels: {
      identity: 'Identity',
      compliance: 'Compliance',
      financial: 'Finances',
      operations: 'Operations',
      growth: 'Growth',
    },
    recipients: [
      { id: 'fund', name: 'Sample fund', kind: 'Fund', icon: 'funder' },
      { id: 'lender', name: 'Sample lender', kind: 'Lender', icon: 'payments' },
      { id: 'accelerator', name: 'Sample accelerator', kind: 'Accelerator', icon: 'accelerator' },
    ],
    receives: (name, layers) => `${name} receives: ${layers}.`,
    receivesNothing: (name) => `${name} receives nothing yet.`,
    revoke: 'Withdraw all access',
    revoked: (name) => `Access withdrawn for ${name}.`,
    hint: 'Try switching dimensions.',
    partners: 'Sample funds, lenders and accelerators. There are no signed partners yet.',
    network: 'Financing network',
  },
  trust: {
    heading: 'What is real today.',
    todayTitle: 'Today',
    today: [
      { part: 'Account and company sign-up', state: 'Test version', live: true },
      { part: 'Data review', state: 'Only checks the format', live: true },
      {
        part: 'Sharing with third parties and the financing network',
        state: 'Planned',
        live: false,
      },
    ],
    notTitle: 'What Fondealo does not do',
    notItems: [
      'It does not lend money.',
      'It does not invest or intermediate investments.',
      'It does not promise you will get financing.',
      'It does not publish or recommend companies.',
      'It does not sell your data.',
    ],
    stellar: 'Built on Stellar · pilot',
    privacy: 'Your personal and tax data is never published on any network or blockchain.',
  },
  faq: {
    heading: 'Questions',
    items: [
      {
        q: 'How much does it cost, and when does it open?',
        a: 'Early access is free. There is no date yet: we will write to you when access opens for your type of company.',
      },
      {
        q: 'Is my company verified when it signs up?',
        a: 'No. Verification is in test mode today and only checks the format of the data. Being verified would not mean you will get financing either.',
      },
      {
        q: 'Will Fondealo get me financing?',
        a: 'No. Fondealo does not lend or recommend companies. You choose who you share your passport with; whoever finances decides on their own.',
      },
      {
        q: 'Do I need a wallet or crypto?',
        a: 'No. You sign in with your email; no wallet, extension or seed phrase.',
      },
    ],
  },
  cta: {
    heading: ['Reserve your', 'passport.'],
    text: 'We will write to you when access opens for your type of company. No spam: leave whenever you want.',
  },
  footer: {
    what: 'Fondealo · company passport for startups and small businesses',
    aria: 'Footer links',
    code: 'Source code',
    codeSr: ' (GitHub, opens in a new tab)',
    haveAccount: 'I have an account',
    rights: '© 2026 Fondealo · Test version',
  },
};

export const content: Record<Locale, LandingContent> = { es, en };
