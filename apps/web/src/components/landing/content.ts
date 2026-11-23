/**
 * Landing copy in Spanish (es-PE, default `/`) and English (`/en`). Kept apart
 * from layout so the claims test reads every string in one place.
 *
 * Rules (docs/brand/identity.md §2–3, docs/design/landing-redesign-2026-11):
 * - Present tense only for what works today (the early-access list, the
 *   welcome email, the initial registration). Everything else is future tense
 *   or marked "Próxima etapa".
 * - The passport uses the product's model (ADR-0013): five dimensions and
 *   five levels of backing. "Comprobado en la fuente" only means the issuing
 *   source checked it. The sample is an illustrative view, labelled as such,
 *   about "Tu empresa", and never shows a level the product cannot reach today.
 * - Fondealo brings startups, businesses and investors onto one platform,
 *   each with their own onboarding and wallet. Structuring and tokenizing
 *   rounds through SPVs is the goal, and is always written as conditional on
 *   obtaining the authorisation (Fondealo does not hold it today). Never
 *   promise profits, returns, a closed round or an amount raised, and never
 *   present a live investment offer.
 */

export type Locale = 'es' | 'en';
/** The five dimensions of the passport (ADR-0013). */
export type LayerId = 'identity' | 'compliance' | 'financial' | 'operations' | 'growth';
/** Levels of backing, weakest first (ADR-0013). */
export type Level = 'declared' | 'document' | 'source' | 'third_party' | 'recorded';
export type SignalState = Level | 'pending';

export const LEVELS: Level[] = ['declared', 'document', 'source', 'third_party', 'recorded'];
export type WhyArtId = 'record' | 'states' | 'round' | 'access';
export type TrustId = 'permission' | 'revocable' | 'offchain' | 'states';

export interface PreviewRow {
  layer: LayerId;
  name: string;
  state: SignalState;
}

export interface JourneyPath {
  id: 'startups' | 'business' | 'investors';
  title: string;
  who: string;
  items: string[];
}

export interface LinkItem {
  href: string;
  label: string;
}

export interface LandingContent {
  lang: string;
  skip: string;
  nav: { href: string; label: string }[];
  header: {
    home: string;
    signIn: string;
    request: string;
    switchLabel: string;
    switchHref: string;
    switchLang: Locale;
    switchAria: string;
    navAria: string;
    menu: string;
    menuClose: string;
  };
  layerNames: Record<LayerId, string>;
  states: Record<SignalState, { label: string; text: string }>;
  hero: {
    eyebrow: string;
    lines: [string, string];
    lead: string;
    cta: string;
    secondary: string;
    note: string;
    globe: string;
    globeMarker: string;
    globeNote: string;
  };
  why: {
    heading: string;
    lead: string;
    items: { id: WhyArtId; title: string; text: string }[];
  };
  platform: {
    heading: string;
    lead: string;
    statesTitle: string;
    tabsAria: string;
    layers: { id: LayerId; text: string; examples: string }[];
    preview: {
      aria: string;
      caption: string;
      title: string;
      company: string;
      companyId: string;
      rows: PreviewRow[];
      footer: string;
    };
  };
  journeys: {
    heading: string;
    lead: string;
    switchAria: string;
    paths: [JourneyPath, JourneyPath, JourneyPath];
  };
  steps: {
    heading: string;
    lead: string;
    items: { title: string; text: string; status: string; live: boolean }[];
  };
  trust: {
    heading: string;
    lead: string;
    conceptLabel: string;
    conceptNote: string;
    tableCaption: string;
    recipientHead: string;
    sees: string;
    hidden: string;
    recipients: { kind: string; layers: LayerId[] }[];
    principles: { id: TrustId; title: string; text: string }[];
    stellar: string;
  };
  capital: {
    heading: string;
    lead: string;
    doTitle: string;
    doItems: string[];
    notTitle: string;
    notItems: string[];
    note: string;
    disclaimerTitle: string;
    disclaimer: string;
  };
  faq: { heading: string; lead: string; leadLink: string; items: { q: string; a: string }[] };
  access: { heading: string; text: string; points: string[] };
  footer: {
    tagline: string;
    aria: string;
    columns: { title: string; links: LinkItem[] }[];
    disclaimer: string;
    rights: string;
  };
}

const es: LandingContent = {
  lang: 'es-PE',
  skip: 'Saltar al contenido',
  nav: [
    { href: '#plataforma', label: 'Plataforma' },
    { href: '#soluciones', label: 'Soluciones' },
    { href: '#como-funciona', label: 'Cómo funciona' },
    { href: '#capital', label: 'Inversionistas' },
    { href: '#faq', label: 'FAQ' },
  ],
  header: {
    home: 'Fondealo, inicio',
    signIn: 'Iniciar sesión',
    request: 'Solicitar acceso',
    switchLabel: 'EN',
    switchHref: '/en',
    switchLang: 'en',
    switchAria: 'Read this page in English',
    navAria: 'Navegación principal',
    menu: 'Abrir menú',
    menuClose: 'Cerrar menú',
  },
  layerNames: {
    identity: 'Identidad',
    compliance: 'Cumplimiento',
    financial: 'Salud financiera',
    operations: 'Operación y tracción',
    growth: 'Preparación para crecer',
  },
  states: {
    declared: {
      label: 'Declarado',
      text: 'Lo aportó tu empresa. Es tu palabra, todavía sin contrastar.',
    },
    document: {
      label: 'Documento',
      text: 'Adjuntaste un documento que lo respalda.',
    },
    source: {
      label: 'En la fuente',
      text: 'Se comprobó con la fuente que lo emite, y el pasaporte dice cuál.',
    },
    third_party: {
      label: 'Por un tercero',
      text: 'Un tercero con nombre lo certificó.',
    },
    recorded: {
      label: 'Pagos registrados',
      text: 'Tu historial de pagos quedó registrado.',
    },
    pending: {
      label: 'Pendiente',
      text: 'Falta el dato o su respaldo. El pasaporte te indica qué completar.',
    },
  },
  hero: {
    eyebrow: 'Para startups, empresas e inversionistas de Latinoamérica',
    lines: ['Tu empresa tiene potencial.', 'Hazlo visible.'],
    lead: 'Ordena tu empresa en un Business Passport y mira qué te falta para tu próxima ronda o financiamiento. Lo compartirás con los inversionistas de la red Fondealo solo si tú lo autorizas.',
    cta: 'Solicitar acceso anticipado',
    secondary: 'Haz tu diagnóstico gratis',
    note: 'Unirte es gratis y no es una solicitud de financiamiento.',
    globe:
      'Globo terráqueo de puntos con Latinoamérica resaltada y Perú marcado. Puedes arrastrarlo para girarlo.',
    globeMarker: 'Perú',
    globeNote: 'Empezamos en Perú.',
  },
  why: {
    heading: '¿Por qué Fondealo?',
    lead: 'Lo que un fondo, una aceleradora o un financiador quiere ver de tu startup, ordenado y con respaldo.',
    items: [
      {
        id: 'record',
        title: 'Un solo registro',
        text: 'La identidad, la tracción y la evidencia de tu startup en un Business Passport, en lugar de archivos sueltos.',
      },
      {
        id: 'states',
        title: 'Cada dato con su respaldo',
        text: 'De lo que declaras a lo comprobado en la fuente. Quien lo lee sabe cuánto pesa cada dato y de dónde viene.',
      },
      {
        id: 'round',
        title: 'Preparado para tu ronda',
        text: 'Ordena lo que suelen pedir fondos y aceleradoras antes de salir a buscar capital.',
      },
      {
        id: 'access',
        title: 'Tú decides quién lo ve',
        text: 'Lo compartirás por partes y con tu permiso, y podrás retirar el acceso cuando quieras.',
      },
    ],
  },
  platform: {
    heading: 'Un registro de tu empresa que se lee de un vistazo.',
    lead: 'El Business Passport ordena tu empresa en cinco dimensiones y muestra cuánto respalda cada dato. Lo que falta se vuelve tu siguiente paso. Elige una dimensión para ver qué reúne.',
    statesTitle: 'Cinco niveles de respaldo, de menor a mayor',
    tabsAria: 'Dimensiones del Business Passport',
    preview: {
      aria: 'Vista ilustrativa del Business Passport de una empresa: diez datos agrupados en cinco dimensiones, cada uno con su nivel de respaldo (declarado, documento o pendiente).',
      caption: 'Vista ilustrativa del producto',
      title: 'Business Passport',
      company: 'Tu empresa S.A.C.',
      companyId: 'RUC 20•• ••• •••',
      rows: [
        { layer: 'identity', name: 'Razón social y RUC', state: 'document' },
        { layer: 'identity', name: 'Equipo fundador', state: 'declared' },
        { layer: 'compliance', name: 'Situación tributaria', state: 'declared' },
        { layer: 'compliance', name: 'Licencia de funcionamiento', state: 'pending' },
        { layer: 'financial', name: 'Ingresos mensuales', state: 'declared' },
        { layer: 'financial', name: 'Estados financieros', state: 'document' },
        { layer: 'operations', name: 'Facturas emitidas', state: 'document' },
        { layer: 'operations', name: 'Clientes activos', state: 'pending' },
        { layer: 'growth', name: 'Uso de los fondos', state: 'declared' },
        { layer: 'growth', name: 'Plan a 12 meses', state: 'pending' },
      ],
      footer: 'Cada dato muestra su nivel de respaldo.',
    },
    layers: [
      {
        id: 'identity',
        text: 'Quién es tu empresa.',
        examples: 'Razón social, RUC, equipo fundador y quién la controla.',
      },
      {
        id: 'compliance',
        text: 'Si está al día.',
        examples: 'Situación tributaria, licencias y estructura societaria.',
      },
      {
        id: 'financial',
        text: 'Si puede pagar o sostenerse.',
        examples: 'Ingresos, márgenes, deuda y estados financieros.',
      },
      {
        id: 'operations',
        text: 'Qué hace y cómo avanza.',
        examples: 'Facturación, clientes, equipo y métricas del negocio.',
      },
      {
        id: 'growth',
        text: 'Si está lista para el siguiente paso.',
        examples: 'Uso de fondos, plan e hitos para una ronda o un financiamiento.',
      },
    ],
  },
  journeys: {
    heading: 'Una plataforma, tres caminos.',
    lead: 'Fondealo empieza por las startups. Empresas, MYPE e inversionistas entran a la misma plataforma, cada uno con su propio onboarding y su wallet.',
    switchAria: 'Elige tu perfil',
    paths: [
      {
        id: 'startups',
        title: 'Startups',
        who: 'En etapa temprana o ya con ingresos.',
        items: [
          'Ordena tracción, equipo y métricas antes de una ronda.',
          'Prepara la información que suelen pedir fondos y aceleradoras.',
          'Separa lo que está respaldado de lo que es proyección.',
        ],
      },
      {
        id: 'business',
        title: 'Empresas y MYPE',
        who: 'Con operación, ventas y proveedores.',
        items: [
          'Reúne ventas, facturas y pagos en un solo registro.',
          'Llega preparada a una solicitud de financiamiento.',
          'Construye una reputación financiera que puedas mostrar.',
        ],
      },
      {
        id: 'investors',
        title: 'Inversionistas',
        who: 'Ángeles, fondos y family offices.',
        items: [
          'Pide acceso hoy; abriremos tu cuenta de inversionista, con onboarding y wallet propios, por etapas.',
          'Revisa los pasaportes que las startups decidan compartirte, con el estado y la fuente de cada dato.',
          'Participa en rondas estructuradas y tokenizadas mediante SPVs cuando contemos con la autorización.',
        ],
      },
    ],
  },
  steps: {
    heading: 'Cómo funciona',
    lead: 'Abrimos Fondealo por etapas. Esto es lo que puedes hacer hoy y lo que viene.',
    items: [
      {
        title: 'Solicita acceso anticipado',
        text: 'Cuéntanos quién eres y qué tipo de empresa tienes. Te escribimos cuando abramos tu acceso.',
        status: 'Disponible hoy',
        live: true,
      },
      {
        title: 'Crea el pasaporte de tu empresa',
        text: 'Registra identidad y actividad. Cada dato empieza como declarado.',
        status: 'Para empresas del acceso anticipado',
        live: true,
      },
      {
        title: 'Respáldalo con evidencia',
        text: 'Adjunta documentos y fuentes para subir el nivel de respaldo de cada dato.',
        status: 'Próxima etapa',
        live: false,
      },
      {
        title: 'Compártelo con permiso',
        text: 'Elige qué partes ve cada destinatario y retira el acceso cuando quieras.',
        status: 'Próxima etapa',
        live: false,
      },
    ],
  },
  trust: {
    heading: 'Tú decides quién ve qué.',
    lead: 'El pasaporte se compartirá por partes y solo con tu permiso. Cada destinatario verá lo que necesita, nada más.',
    conceptLabel: 'Vista conceptual',
    conceptNote:
      'Así funcionará el control de acceso. Se habilitará en una próxima etapa; hoy no se comparte ningún pasaporte.',
    tableCaption: 'Ejemplo de qué partes del pasaporte vería cada tipo de destinatario',
    recipientHead: 'Destinatario',
    sees: 'Puede ver',
    hidden: 'No puede ver',
    recipients: [
      { kind: 'Fondo de inversión', layers: ['identity', 'operations', 'growth'] },
      { kind: 'Entidad financiera', layers: ['identity', 'compliance', 'financial'] },
      { kind: 'Aceleradora', layers: ['identity', 'operations'] },
    ],
    principles: [
      {
        id: 'permission',
        title: 'Acceso con permiso',
        text: 'Nada se comparte sin que tú lo autorices, parte por parte.',
      },
      {
        id: 'revocable',
        title: 'Revocable',
        text: 'Podrás retirar el acceso de cualquier destinatario cuando quieras.',
      },
      {
        id: 'offchain',
        title: 'Datos fuera de blockchain',
        text: 'Tus datos personales y tributarios se guardan fuera de blockchain.',
      },
      {
        id: 'states',
        title: 'Nada comprobado sin fuente',
        text: 'Un dato solo figura como comprobado si se contrastó con la fuente que lo emite, y el pasaporte dice cuál.',
      },
    ],
    stellar: 'Construido sobre Stellar · piloto',
  },
  capital: {
    heading: 'Startups e inversionistas, en la misma plataforma.',
    lead: 'Fondealo reúne a startups, empresas e inversionistas, cada uno con su onboarding y su wallet. Nuestro objetivo es obtener la autorización para estructurar y tokenizar rondas mediante SPVs, y acompañarte en todo ese proceso.',
    doTitle: 'Lo que hace Fondealo',
    doItems: [
      'Recibe hoy las solicitudes de acceso de inversionistas; su cuenta, con onboarding y wallet propios, se abre por etapas.',
      'Te presentará a los inversionistas que se unan a la red, que solo verán tu pasaporte si tú lo autorizas.',
      'Te acompañará a estructurar y tokenizar tu ronda mediante un SPV, una vez que contemos con la autorización.',
    ],
    notTitle: 'Lo que Fondealo no promete',
    notItems: [
      'No garantiza que tu ronda se cierre ni el monto que levantes.',
      'No promete ganancias a los inversionistas.',
      'No estructura ni tokeniza rondas antes de contar con la autorización correspondiente.',
    ],
    note: 'La oferta de valores y la tokenización de capital son actividades reguladas. Fondealo trabaja para obtener la autorización necesaria; hasta entonces, no se ofrece ni se coloca ninguna inversión a través de la plataforma.',
    disclaimerTitle: 'Aviso importante',
    disclaimer:
      'La red de inversionistas de Fondealo está en formación. Hoy no presentamos startups a inversionistas ni se realiza ninguna inversión, aporte o transferencia de dinero a través de la plataforma. Nada en este sitio es una oferta de valores, una invitación a invertir ni una recomendación de inversión.',
  },
  faq: {
    heading: 'Preguntas frecuentes',
    lead: '¿Tienes otra pregunta? Respóndenos al correo de bienvenida que recibirás al',
    leadLink: 'unirte a la lista.',
    items: [
      {
        q: '¿Qué es Fondealo?',
        a: 'Una plataforma para construir el Business Passport de tu empresa: un registro ordenado en cinco dimensiones que muestra qué respalda cada dato y qué te falta, y que podrás compartir con quien elijas. Hoy estamos en acceso anticipado.',
      },
      {
        q: '¿Qué es el Business Passport?',
        a: 'Es el pasaporte de tu empresa. Agrupa sus datos en cinco dimensiones (identidad, cumplimiento, salud financiera, operación y tracción, y preparación para crecer) y muestra el nivel de respaldo de cada uno, de lo declarado a lo comprobado en la fuente.',
      },
      {
        q: '¿Sirve para startups, empresas e inversionistas?',
        a: 'Sí. Startups y empresas usan el mismo pasaporte: una startup prepara tracción y métricas para una ronda; una empresa o MYPE, ventas, facturas y pagos. Los inversionistas tienen su propia cuenta y solo ven los pasaportes que cada empresa decide compartirles.',
      },
      {
        q: '¿Qué es una ronda de inversión y cómo ayuda Fondealo?',
        a: 'Es cuando una startup recibe capital a cambio de una participación en la empresa. Fondealo reúne a startups e inversionistas en la misma plataforma: tu pasaporte ordena lo que ellos suelen pedir y te permitirá presentarte a los inversionistas de la red, siempre con tu permiso. No garantizamos que la ronda se cierre.',
      },
      {
        q: '¿Qué es la tokenización de capital?',
        a: 'Es representar participaciones o instrumentos de una empresa como registros digitales, por ejemplo a través de un SPV (una sociedad creada solo para ese fin). Es una actividad regulada: Fondealo trabaja para obtener la autorización que le permita estructurarla y acompañarte en el proceso. Mientras tanto, te ayudamos a preparar la información.',
      },
      {
        q: '¿Qué significan los niveles de respaldo?',
        a: 'Dicen cuánto puedes confiar en cada dato. Si lo aportó tu empresa, figura como declarado; si adjuntaste un documento, como documento; si se contrastó con la fuente que lo emite o lo certificó un tercero, el pasaporte dice cuál. Si falta, figura como pendiente. Los niveles más altos se habilitarán por etapas durante el acceso anticipado.',
      },
      {
        q: '¿Cuánto cuesta y cómo accedo?',
        a: 'Unirte a la lista de acceso anticipado es gratis. Aún no hemos definido precios ni una fecha de apertura general; te escribiremos por correo cuando haya novedades.',
      },
      {
        q: '¿Cómo protegen mi información?',
        a: 'Usamos los datos de la lista solo para lo que aceptas en el formulario, y puedes pedir que los borremos cuando quieras. Tus datos personales y tributarios no se guardan en blockchain, y el pasaporte solo se compartirá con tu permiso.',
      },
    ],
  },
  access: {
    heading: 'Solicita acceso anticipado.',
    text: 'Estamos abriendo Fondealo por etapas. Cuéntanos sobre ti y tu empresa, y te escribiremos cuando tengamos un lugar para ti.',
    points: [
      'Unirte es gratis.',
      'Recibirás un correo de bienvenida del equipo fundador.',
      'Puedes pedir que borremos tus datos cuando quieras.',
    ],
  },
  footer: {
    tagline:
      'Fondealo construye el Business Passport: tu empresa en cinco dimensiones, cada dato con su nivel de respaldo.',
    aria: 'Enlaces del pie de página',
    columns: [
      {
        title: 'Plataforma',
        links: [
          { href: '#plataforma', label: 'Business Passport' },
          { href: '#soluciones', label: 'Soluciones' },
          { href: '#como-funciona', label: 'Cómo funciona' },
          { href: '#capital', label: 'Inversionistas' },
          { href: '#faq', label: 'Preguntas frecuentes' },
        ],
      },
      {
        title: 'Cuenta',
        links: [
          { href: '#lista', label: 'Solicitar acceso' },
          { href: '/onboarding', label: 'Iniciar sesión' },
        ],
      },
      {
        title: 'Legal',
        links: [
          { href: '/privacidad', label: 'Privacidad' },
          { href: '/aviso-legal', label: 'Aviso legal' },
        ],
      },
    ],
    disclaimer:
      'Fondealo no es una entidad financiera y no presta dinero. Su red de inversionistas está en formación: hoy no intermedia inversiones ni ofrece valores o tokens, y lo hará solo con la autorización correspondiente.',
    rights: '© 2026 Fondealo',
  },
};

const en: LandingContent = {
  lang: 'en',
  skip: 'Skip to content',
  nav: [
    { href: '#plataforma', label: 'Platform' },
    { href: '#soluciones', label: 'Solutions' },
    { href: '#como-funciona', label: 'How it works' },
    { href: '#capital', label: 'Investors' },
    { href: '#faq', label: 'FAQ' },
  ],
  header: {
    home: 'Fondealo, home',
    signIn: 'Sign in',
    request: 'Request access',
    switchLabel: 'ES',
    switchHref: '/',
    switchLang: 'es',
    switchAria: 'Leer esta página en español',
    navAria: 'Main navigation',
    menu: 'Open menu',
    menuClose: 'Close menu',
  },
  layerNames: {
    identity: 'Identity',
    compliance: 'Compliance',
    financial: 'Financial health',
    operations: 'Operations and traction',
    growth: 'Readiness to grow',
  },
  states: {
    declared: {
      label: 'Declared',
      text: 'Your company supplied it. It is your word, not yet checked.',
    },
    document: {
      label: 'Document',
      text: 'You attached a document that backs it up.',
    },
    source: {
      label: 'At the source',
      text: 'It was checked with the source that issues it, and the passport names it.',
    },
    third_party: {
      label: 'By a third party',
      text: 'A named third party certified it.',
    },
    recorded: {
      label: 'Recorded payments',
      text: 'Your repayment history was recorded.',
    },
    pending: {
      label: 'Pending',
      text: 'The data point or its backing is missing. The passport tells you what to complete.',
    },
  },
  hero: {
    eyebrow: 'For startups, companies and investors in Latin America',
    lines: ['Your company has potential.', 'Make it visible.'],
    lead: 'Organise your company in a Business Passport and see what you still need for your next round or financing. You will share it with investors in the Fondealo network only if you allow it.',
    cta: 'Request early access',
    secondary: 'Take the free readiness check (in Spanish)',
    note: 'Joining is free and is not a financing application.',
    globe:
      'Dotted globe with Latin America highlighted and Peru marked. You can drag it to turn it.',
    globeMarker: 'Peru',
    globeNote: 'We are starting in Peru.',
  },
  why: {
    heading: 'Why Fondealo?',
    lead: 'What a fund, an accelerator or a lender wants to see from your startup, organised and backed up.',
    items: [
      {
        id: 'record',
        title: 'One record',
        text: 'Your startup’s identity, traction and evidence in one Business Passport, instead of scattered files.',
      },
      {
        id: 'states',
        title: 'Every data point has its backing',
        text: 'From what you declare to what is checked at the source. Whoever reads it knows how much each data point weighs and where it comes from.',
      },
      {
        id: 'round',
        title: 'Ready for your round',
        text: 'Organise what funds and accelerators usually ask for before you go out to raise capital.',
      },
      {
        id: 'access',
        title: 'You decide who sees it',
        text: 'You will share it in parts and with your permission, and you will be able to withdraw access at any time.',
      },
    ],
  },
  platform: {
    heading: 'A record of your company you can read at a glance.',
    lead: 'The Business Passport organises your company into five dimensions and shows how well each data point is backed. What is missing becomes your next step. Pick a dimension to see what it holds.',
    statesTitle: 'Five levels of backing, weakest first',
    tabsAria: 'Business Passport dimensions',
    preview: {
      aria: 'Illustrative view of a company’s Business Passport: ten data points grouped into five dimensions, each with its level of backing (declared, document or pending).',
      caption: 'Illustrative product view',
      title: 'Business Passport',
      company: 'Your company S.A.C.',
      companyId: 'RUC 20•• ••• •••',
      rows: [
        { layer: 'identity', name: 'Legal name and tax ID', state: 'document' },
        { layer: 'identity', name: 'Founding team', state: 'declared' },
        { layer: 'compliance', name: 'Tax standing', state: 'declared' },
        { layer: 'compliance', name: 'Operating licence', state: 'pending' },
        { layer: 'financial', name: 'Monthly revenue', state: 'declared' },
        { layer: 'financial', name: 'Financial statements', state: 'document' },
        { layer: 'operations', name: 'Invoices issued', state: 'document' },
        { layer: 'operations', name: 'Active customers', state: 'pending' },
        { layer: 'growth', name: 'Use of funds', state: 'declared' },
        { layer: 'growth', name: '12-month plan', state: 'pending' },
      ],
      footer: 'Each data point shows its level of backing.',
    },
    layers: [
      {
        id: 'identity',
        text: 'Who your company is.',
        examples: 'Legal name, tax ID, founding team and who controls it.',
      },
      {
        id: 'compliance',
        text: 'Whether it is up to date.',
        examples: 'Tax standing, licences and corporate structure.',
      },
      {
        id: 'financial',
        text: 'Whether it can repay or sustain itself.',
        examples: 'Revenue, margins, debt and financial statements.',
      },
      {
        id: 'operations',
        text: 'What it does and how it is moving.',
        examples: 'Invoicing, customers, team and business metrics.',
      },
      {
        id: 'growth',
        text: 'Whether it is ready for the next step.',
        examples: 'Use of funds, plan and milestones for a round or financing.',
      },
    ],
  },
  journeys: {
    heading: 'One platform, three paths.',
    lead: 'Fondealo starts with startups. Businesses, SMEs and investors join the same platform, each with their own onboarding and wallet.',
    switchAria: 'Choose your profile',
    paths: [
      {
        id: 'startups',
        title: 'Startups',
        who: 'Early stage or already generating revenue.',
        items: [
          'Organise traction, team and metrics before a round.',
          'Prepare the information funds and accelerators usually ask for.',
          'Separate what is backed up from what is a projection.',
        ],
      },
      {
        id: 'business',
        title: 'Businesses and SMEs',
        who: 'Operating, with sales and suppliers.',
        items: [
          'Bring sales, invoices and payments together in one record.',
          'Arrive prepared at a financing application.',
          'Build a financial reputation you can show.',
        ],
      },
      {
        id: 'investors',
        title: 'Investors',
        who: 'Angels, funds and family offices.',
        items: [
          'Request access today; we will open your investor account, with its own onboarding and wallet, in stages.',
          'Review the passports startups choose to share with you, with the state and source of every data point.',
          'Take part in rounds structured and tokenized through SPVs once we hold the authorisation.',
        ],
      },
    ],
  },
  steps: {
    heading: 'How it works',
    lead: 'We are opening Fondealo in stages. Here is what you can do today and what comes next.',
    items: [
      {
        title: 'Request early access',
        text: 'Tell us who you are and what kind of company you run. We will write when your access opens.',
        status: 'Available today',
        live: true,
      },
      {
        title: 'Create your company’s passport',
        text: 'Record identity and activity. Every data point starts as declared.',
        status: 'For early-access companies',
        live: true,
      },
      {
        title: 'Back it up with evidence',
        text: 'Attach documents and sources to raise the backing of each data point.',
        status: 'Next stage',
        live: false,
      },
      {
        title: 'Share it with permission',
        text: 'Choose which parts each recipient sees and withdraw access whenever you want.',
        status: 'Next stage',
        live: false,
      },
    ],
  },
  trust: {
    heading: 'You decide who sees what.',
    lead: 'The passport will be shared in parts and only with your permission. Each recipient will see what they need, nothing more.',
    conceptLabel: 'Concept view',
    conceptNote:
      'This is how access control will work. It will be enabled in a later stage; no passport is shared today.',
    tableCaption: 'Example of which parts of the passport each type of recipient would see',
    recipientHead: 'Recipient',
    sees: 'Can see',
    hidden: 'Cannot see',
    recipients: [
      { kind: 'Investment fund', layers: ['identity', 'operations', 'growth'] },
      { kind: 'Financial institution', layers: ['identity', 'compliance', 'financial'] },
      { kind: 'Accelerator', layers: ['identity', 'operations'] },
    ],
    principles: [
      {
        id: 'permission',
        title: 'Permissioned access',
        text: 'Nothing is shared unless you authorise it, part by part.',
      },
      {
        id: 'revocable',
        title: 'Revocable',
        text: 'You will be able to withdraw any recipient’s access whenever you want.',
      },
      {
        id: 'offchain',
        title: 'Data off the blockchain',
        text: 'Your personal and tax data is stored off the blockchain.',
      },
      {
        id: 'states',
        title: 'Nothing checked without a source',
        text: 'A data point only shows as checked if it was checked with the source that issues it, and the passport names it.',
      },
    ],
    stellar: 'Built on Stellar · pilot',
  },
  capital: {
    heading: 'Startups and investors, on the same platform.',
    lead: 'Fondealo brings startups, businesses and investors together, each with their own onboarding and wallet. Our goal is to obtain the authorisation to structure and tokenize rounds through SPVs, and to guide you through the whole process.',
    doTitle: 'What Fondealo does',
    doItems: [
      'Takes access requests from investors today; their account, with its own onboarding and wallet, opens in stages.',
      'Will introduce you to investors who join the network, who only see your passport if you allow it.',
      'Will guide you in structuring and tokenizing your round through an SPV, once we hold the authorisation.',
    ],
    notTitle: 'What Fondealo does not promise',
    notItems: [
      'Does not guarantee that your round closes or the amount you raise.',
      'Does not promise profits to investors.',
      'Does not structure or tokenize rounds before holding the required authorisation.',
    ],
    note: 'Securities offerings and capital tokenization are regulated activities. Fondealo is working to obtain the required authorisation; until then, no investment is offered or placed through the platform.',
    disclaimerTitle: 'Important notice',
    disclaimer:
      'The Fondealo investor network is being formed. Today we do not introduce startups to investors, and no investment, contribution or transfer of money takes place through the platform. Nothing on this site is an offer of securities, an invitation to invest or investment advice.',
  },
  faq: {
    heading: 'Frequently asked questions',
    lead: 'Another question? Reply to the welcome email you get when you',
    leadLink: 'join the list.',
    items: [
      {
        q: 'What is Fondealo?',
        a: 'A platform to build your company’s Business Passport: a record organised into five dimensions that shows what backs each data point and what is missing, and that you will be able to share with whoever you choose. We are in early access today.',
      },
      {
        q: 'What is the Business Passport?',
        a: 'It is your company’s passport. It groups its data into five dimensions (identity, compliance, financial health, operations and traction, and readiness to grow) and shows the level of backing of each one, from declared to checked at the source.',
      },
      {
        q: 'Is it for startups, businesses and investors?',
        a: 'Yes. Startups and businesses use the same passport: a startup prepares traction and metrics for a round; a business or SME, sales, invoices and payments. Investors have their own account and only see the passports each company chooses to share with them.',
      },
      {
        q: 'What is an investment round, and how does Fondealo help?',
        a: 'It is when a startup receives capital in exchange for a stake in the company. Fondealo brings startups and investors onto the same platform: your passport organises what they usually ask for and will let you introduce yourself to investors in the network, always with your permission. We do not guarantee that the round closes.',
      },
      {
        q: 'What is capital tokenization?',
        a: 'It means representing a company’s shares or instruments as digital records, for example through an SPV (a company set up only for that purpose). It is a regulated activity: Fondealo is working to obtain the authorisation to structure it and guide you through the process. In the meantime, we help you prepare the information.',
      },
      {
        q: 'What do the levels of backing mean?',
        a: 'They tell you how far you can rely on each data point. If your company supplied it, it shows as declared; if you attached a document, as document; if it was checked with the source that issues it or certified by a third party, the passport names which. If it is missing, it shows as pending. The higher levels will be enabled in stages during early access.',
      },
      {
        q: 'How much does it cost, and how do I get access?',
        a: 'Joining the early-access list is free. We have not set prices or a general opening date yet; we will email you when there is news.',
      },
      {
        q: 'How is my information protected?',
        a: 'We use the list data only for what you agree to on the form, and you can ask us to delete it at any time. Your personal and tax data is not stored on a blockchain, and the passport will only be shared with your permission.',
      },
    ],
  },
  access: {
    heading: 'Request early access.',
    text: 'We are opening Fondealo in stages. Tell us about yourself and your company, and we will write when we have a place for you.',
    points: [
      'Joining is free.',
      'You will get a welcome email from the founding team.',
      'You can ask us to delete your data at any time.',
    ],
  },
  footer: {
    tagline:
      'Fondealo builds the Business Passport: your company in five dimensions, each data point with its level of backing.',
    aria: 'Footer links',
    columns: [
      {
        title: 'Platform',
        links: [
          { href: '#plataforma', label: 'Business Passport' },
          { href: '#soluciones', label: 'Solutions' },
          { href: '#como-funciona', label: 'How it works' },
          { href: '#capital', label: 'Investors' },
          { href: '#faq', label: 'FAQ' },
        ],
      },
      {
        title: 'Account',
        links: [
          { href: '#lista', label: 'Request access' },
          { href: '/onboarding', label: 'Sign in' },
        ],
      },
      {
        title: 'Legal',
        links: [
          { href: '/en/privacy', label: 'Privacy' },
          { href: '/en/legal', label: 'Legal notice' },
        ],
      },
    ],
    disclaimer:
      'Fondealo is not a financial institution and does not lend. Its investor network is being formed: today it does not intermediate investments or offer securities or tokens, and will only do so with the required authorisation.',
    rights: '© 2026 Fondealo',
  },
};

export const content: Record<Locale, LandingContent> = { es, en };
