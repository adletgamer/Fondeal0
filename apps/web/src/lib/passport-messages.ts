/**
 * Business Passport copy (credential, readiness by dimension, roadmap, risk).
 * Keys are the es-PE source text; the pair is [es-PE, en]. Business data
 * (legal name, place) is never translated.
 */
export const PASSPORT_MESSAGES: Record<string, readonly [string, string]> = {
  // ---- on-chain verification ----
  'Credencial KYB vigente en Stellar': [
    'Credencial KYB vigente en Stellar',
    'KYB credential valid on Stellar',
  ],
  'Tu credencial KYB venció': ['Tu credencial KYB venció', 'Your KYB credential has expired'],
  'Tu credencial KYB fue revocada': [
    'Tu credencial KYB fue revocada',
    'Your KYB credential was revoked',
  ],
  'Tu credencial KYB está suspendida': [
    'Tu credencial KYB está suspendida',
    'Your KYB credential is suspended',
  ],
  'Tu Pasaporte aún no tiene credencial KYB en Stellar': [
    'Tu Pasaporte aún no tiene credencial KYB en Stellar',
    'Your Passport has no KYB credential on Stellar yet',
  ],
  Vigente: ['Vigente', 'Valid'],
  Pendiente: ['Pendiente', 'Pending'],
  'Sin validez': ['Sin validez', 'Not valid'],
  'Vence el {p0}. Comparte el enlace con quien quiera comprobarlo; no necesita cuenta.': [
    'Vence el {p0}. Comparte el enlace con quien quiera comprobarlo; no necesita cuenta.',
    'Expires on {p0}. Share the link with anyone who wants to check it; they need no account.',
  ],
  'Cuando Fondealo apruebe tu verificación, la credencial se firmará en la red.': [
    'Cuando Fondealo apruebe tu verificación, la credencial se firmará en la red.',
    'Once Fondealo approves your verification, the credential will be signed on the network.',
  ],
  'Solicita una nueva verificación para renovarla.': [
    'Solicita una nueva verificación para renovarla.',
    'Request a new verification to renew it.',
  ],
  'Abrir verificación pública': ['Abrir verificación pública', 'Open public verification'],
  // ---- page ----
  'Tu Pasaporte Empresarial — Fondealo': [
    'Tu Pasaporte Empresarial — Fondealo',
    'Your Business Passport — Fondealo',
  ],
  'Tu Pasaporte Empresarial': ['Tu Pasaporte Empresarial', 'Your Business Passport'],
  'Lo que hoy respalda a tu empresa, de dónde viene cada dato y qué falta para fortalecerlo.': [
    'Lo que hoy respalda a tu empresa, de dónde viene cada dato y qué falta para fortalecerlo.',
    'What backs your business today, where each fact comes from and what is missing to strengthen it.',
  ],
  'Perfil: {p0}': ['Perfil: {p0}', 'Profile: {p0}'],
  'por confirmar': ['por confirmar', 'to be confirmed'],
  MYPE: ['MYPE', 'Small business (MYPE)'],
  Startup: ['Startup', 'Startup'],
  'Pyme en crecimiento': ['Pyme en crecimiento', 'Growing SME'],
  'Qué respalda cada dimensión': ['Qué respalda cada dimensión', 'What backs each dimension'],
  'Un dato declarado no es lo mismo que uno verificado. Aquí ves cada uno con su nivel de respaldo y lo que falta para subirlo.':
    [
      'Un dato declarado no es lo mismo que uno verificado. Aquí ves cada uno con su nivel de respaldo y lo que falta para subirlo.',
      'A declared fact is not the same as a verified one. Here you see each one with its level of backing and what is missing to raise it.',
    ],
  'Riesgo e historial de pagos': ['Riesgo e historial de pagos', 'Risk and repayment history'],
  'Hoy la banda de riesgo depende solo de tu historial de pagos en Fondealo. Las dimensiones de arriba todavía no la modifican.':
    [
      'Hoy la banda de riesgo depende solo de tu historial de pagos en Fondealo. Las dimensiones de arriba todavía no la modifican.',
      'Today the risk band depends only on your repayment history in Fondealo. The dimensions above do not change it yet.',
    ],
  'Banda de riesgo y garantía': ['Banda de riesgo y garantía', 'Risk band and collateral'],
  'La misma tabla para todas las empresas: pagar a tiempo sube el puntaje, mejora la banda y reduce la garantía que pide el siguiente préstamo. Las tasas son referenciales.':
    [
      'La misma tabla para todas las empresas: pagar a tiempo sube el puntaje, mejora la banda y reduce la garantía que pide el siguiente préstamo. Las tasas son referenciales.',
      'The same table for every business: repaying on time raises the score, improves the band and lowers the collateral the next loan needs. Rates are for reference only.',
    ],
  'Tu banda actual': ['Tu banda actual', 'Your current band'],
  'Banda {p0}': ['Banda {p0}', 'Band {p0}'],
  '{p0} % de garantía': ['{p0} % de garantía', '{p0}% collateral'],
  'Tasa anual referencial ~{p0} %': [
    'Tasa anual referencial ~{p0} %',
    'Reference annual rate ~{p0}%',
  ],

  // ---- credential ----
  Excelente: ['Excelente', 'Excellent'],
  Sólida: ['Sólida', 'Strong'],
  'En construcción': ['En construcción', 'Building'],
  'En observación': ['En observación', 'Watch'],
  'Riesgo alto': ['Riesgo alto', 'High risk'],
  Pagados: ['Pagados', 'Repaid'],
  Racha: ['Racha', 'Streak'],
  Historial: ['Historial', 'History'],
  '{p0} meses': ['{p0} meses', '{p0} months'],
  'Identidad de la empresa': ['Identidad de la empresa', 'Business identity'],
  'Pasaporte Empresarial': ['Pasaporte Empresarial', 'Business Passport'],
  'Datos del Pasaporte y su origen': [
    'Datos del Pasaporte y su origen',
    'Passport data and provenance',
  ],
  'Datos ilustrativos': ['Datos ilustrativos', 'Illustrative data'],
  'Datos registrados': ['Datos registrados', 'Recorded data'],
  'Puntaje de ejemplo': ['Puntaje de ejemplo', 'Sample score'],
  'Puntaje registrado': ['Puntaje registrado', 'Recorded score'],
  'Señales de crédito': ['Señales de crédito', 'Credit signals'],
  'Ver en el explorador ↗': ['Ver en el explorador ↗', 'View in explorer ↗'],

  // ---- appearance ----
  Líneas: ['Líneas', 'Lines'],
  Puntos: ['Puntos', 'Dots'],
  Liso: ['Liso', 'Plain'],
  Esmeralda: ['Esmeralda', 'Emerald'],
  'Cian eléctrico': ['Cian eléctrico', 'Electric cyan'],
  Aurora: ['Aurora', 'Aurora'],
  Violeta: ['Violeta', 'Violet'],
  'Oro nocturno': ['Oro nocturno', 'Midnight gold'],
  Propio: ['Propio', 'Custom'],
  'Personalizar apariencia': ['Personalizar apariencia', 'Customise appearance'],
  'Cambia solo los colores y el patrón de la parte superior. La vista previa es inmediata.': [
    'Cambia solo los colores y el patrón de la parte superior. La vista previa es inmediata.',
    'Change only the colours and pattern of the top section. The preview updates instantly.',
  ],
  'Tema de color': ['Tema de color', 'Colour theme'],
  'Elegir un color de acento propio': [
    'Elegir un color de acento propio',
    'Choose your own accent colour',
  ],
  'Color de acento': ['Color de acento', 'Accent colour'],
  Patrón: ['Patrón', 'Pattern'],
  'Guardar apariencia': ['Guardar apariencia', 'Save appearance'],
  Restablecer: ['Restablecer', 'Reset'],
  'Ingresa un color válido, como #22d3ee.': [
    'Ingresa un color válido, como #22d3ee.',
    'Enter a valid colour, like #22d3ee.',
  ],
  'El estilo no cambia los datos.': [
    'El estilo no cambia los datos.',
    'Styling does not change the data.',
  ],
  'Los colores no modifican el estado KYB, el puntaje ni el historial. La tarjeta indica de dónde vienen sus datos; un registro en Testnet por sí solo no prueba una revisión KYB independiente.':
    [
      'Los colores no modifican el estado KYB, el puntaje ni el historial. La tarjeta indica de dónde vienen sus datos; un registro en Testnet por sí solo no prueba una revisión KYB independiente.',
      'Colours do not change the KYB status, the score or the history. The card states where its data comes from; a Testnet record alone does not prove an independent KYB review.',
    ],
  'Solo las cuentas de empresa pueden personalizar un Pasaporte.': [
    'Solo las cuentas de empresa pueden personalizar un Pasaporte.',
    'Only business accounts can style a Passport.',
  ],
  'Elige uno de los temas de color disponibles.': [
    'Elige uno de los temas de color disponibles.',
    'Pick one of the available colour themes.',
  ],
  'Elige uno de los patrones disponibles.': [
    'Elige uno de los patrones disponibles.',
    'Pick one of the available patterns.',
  ],
  'Primero verifica tu empresa; luego podrás personalizar su Pasaporte.': [
    'Primero verifica tu empresa; luego podrás personalizar su Pasaporte.',
    'Verify your business first; then you can style its Passport.',
  ],
  'No pudimos guardar el tema. Inténtalo de nuevo en un momento.': [
    'No pudimos guardar el tema. Inténtalo de nuevo en un momento.',
    'We could not save your theme. Try again in a moment.',
  ],
  'Apariencia del Pasaporte guardada.': [
    'Apariencia del Pasaporte guardada.',
    'Passport look saved.',
  ],

  // ---- score ----
  'Cómo se mueve tu puntaje': ['Cómo se mueve tu puntaje', 'How your score moves'],
  'Con tu puntaje actual ({p0}) y tu racha ({p1}), el próximo pago a tiempo de un préstamo fondeado por un inversionista suma':
    [
      'Con tu puntaje actual ({p0}) y tu racha ({p1}), el próximo pago a tiempo de un préstamo fondeado por un inversionista suma',
      'At your current score ({p0}) and streak ({p1}), the next on-time repayment of an investor-funded loan adds',
    ],
  '+{p0} puntos': ['+{p0} puntos', '+{p0} points'],
  'Las subidas se achican cerca de 1000; las penalidades son fijas.': [
    'Las subidas se achican cerca de 1000; las penalidades son fijas.',
    'Gains shrink near 1000; penalties are fixed.',
  ],
  'Próximo pago a tiempo (préstamo fondeado por un inversionista)': [
    'Próximo pago a tiempo (préstamo fondeado por un inversionista)',
    'Next on-time repayment (loan funded by an investor)',
  ],
  'Pago con atraso': ['Pago con atraso', 'Late repayment'],
  Incumplimiento: ['Incumplimiento', 'Default'],
  'Préstamo autofinanciado (no suma puntos)': [
    'Préstamo autofinanciado (no suma puntos)',
    'Self-funded loan (adds no points)',
  ],

  // ---- readiness ----
  'Declarado por la empresa': ['Declarado por la empresa', 'Declared by the business'],
  'Documento adjunto': ['Documento adjunto', 'Document attached'],
  'Verificado en la fuente': ['Verificado en la fuente', 'Verified at the source'],
  'Certificado por un tercero': ['Certificado por un tercero', 'Certified by a third party'],
  'Comportamiento on-chain': ['Comportamiento on-chain', 'On-chain behaviour'],
  'Sin evidencia registrada': ['Sin evidencia registrada', 'No recorded evidence'],
  'No cuenta como evidencia': ['No cuenta como evidencia', 'Does not count as evidence'],
  'Preparación por dimensión': ['Preparación por dimensión', 'Readiness by dimension'],
  'Cada dimensión muestra el respaldo más fuerte que tiene hoy, de lo que tu empresa declara a lo que se comprueba en la fuente.':
    [
      'Cada dimensión muestra el respaldo más fuerte que tiene hoy, de lo que tu empresa declara a lo que se comprueba en la fuente.',
      'Each dimension shows the strongest backing it has today, from what your business declares to what is checked at the source.',
    ],
  'de 5 con evidencia': ['de 5 con evidencia', 'of 5 with evidence'],
  'Escala de respaldo, de menor a mayor': [
    'Escala de respaldo, de menor a mayor',
    'Backing scale, weakest first',
  ],
  'Lo que hay': ['Lo que hay', 'What is there'],
  'Lo que falta': ['Lo que falta', 'What is missing'],
  'Se evalúa a partir de las otras cuatro dimensiones y de lo que buscas financiar.': [
    'Se evalúa a partir de las otras cuatro dimensiones y de lo que buscas financiar.',
    'Assessed from the other four dimensions and from what you want to finance.',
  ],
  'Todavía no hay datos registrados en esta dimensión.': [
    'Todavía no hay datos registrados en esta dimensión.',
    'There is no recorded data in this dimension yet.',
  ],
  'Hoja de ruta': ['Hoja de ruta', 'Roadmap'],
  'Los siguientes pasos, empezando por las dimensiones con menos respaldo. Completarlos fortalece tu Pasaporte; no garantiza la aprobación de un financiamiento.':
    [
      'Los siguientes pasos, empezando por las dimensiones con menos respaldo. Completarlos fortalece tu Pasaporte; no garantiza la aprobación de un financiamiento.',
      'Your next steps, starting with the least-backed dimensions. Completing them strengthens your Passport; it does not guarantee that financing will be approved.',
    ],
  Perfil: ['Perfil', 'Profile'],
  'Confirmar si tu empresa es MYPE o startup': [
    'Confirmar si tu empresa es MYPE o startup',
    'Confirm whether your business is a small business or a startup',
  ],

  // dimensions
  'Identidad empresarial': ['Identidad empresarial', 'Business identity'],
  Cumplimiento: ['Cumplimiento', 'Compliance'],
  'Salud financiera': ['Salud financiera', 'Financial health'],
  'Operación y tracción': ['Operación y tracción', 'Operations and traction'],
  'Preparación para crecer': ['Preparación para crecer', 'Readiness to grow'],

  // questions
  '¿La empresa existe legalmente y sabemos quién la controla?': [
    '¿La empresa existe legalmente y sabemos quién la controla?',
    'Does the business legally exist, and do we know who controls it?',
  ],
  '¿La sociedad está constituida y sabemos quiénes son los fundadores?': [
    '¿La sociedad está constituida y sabemos quiénes son los fundadores?',
    'Is the company incorporated, and do we know who the founders are?',
  ],
  '¿Está al día con sus obligaciones tributarias y legales?': [
    '¿Está al día con sus obligaciones tributarias y legales?',
    'Is it up to date with its tax and legal obligations?',
  ],
  '¿Está activa y habida en SUNAT y sin deuda coactiva?': [
    '¿Está activa y habida en SUNAT y sin deuda coactiva?',
    'Is it active and locatable at SUNAT, with no tax debt under enforcement?',
  ],
  '¿Su estructura societaria, cap table y propiedad intelectual están en orden?': [
    '¿Su estructura societaria, cap table y propiedad intelectual están en orden?',
    'Are its corporate structure, cap table and intellectual property in order?',
  ],
  '¿Está al día en SUNAT y tiene su estructura societaria en orden?': [
    '¿Está al día en SUNAT y tiene su estructura societaria en orden?',
    'Is it up to date at SUNAT, with its corporate structure in order?',
  ],
  '¿Tiene capacidad de pago o recursos para operar?': [
    '¿Tiene capacidad de pago o recursos para operar?',
    'Can it repay, or does it have the resources to operate?',
  ],
  '¿Sus ventas y márgenes alcanzan para pagar una deuda?': [
    '¿Sus ventas y márgenes alcanzan para pagar una deuda?',
    'Are its sales and margins enough to repay a debt?',
  ],
  '¿Cuánto runway tiene y cómo evolucionan sus métricas unitarias?': [
    '¿Cuánto runway tiene y cómo evolucionan sus métricas unitarias?',
    'How much runway does it have, and how are its unit economics trending?',
  ],
  '¿Sus flujos sostienen el crecimiento que busca?': [
    '¿Sus flujos sostienen el crecimiento que busca?',
    'Do its cash flows support the growth it is after?',
  ],
  '¿Tiene clientes reales y actividad sostenida?': [
    '¿Tiene clientes reales y actividad sostenida?',
    'Does it have real customers and sustained activity?',
  ],
  '¿Factura de forma estable y a varios clientes?': [
    '¿Factura de forma estable y a varios clientes?',
    'Does it invoice steadily and to several customers?',
  ],
  '¿El producto tiene usuarios, clientes o métricas que lo respalden?': [
    '¿El producto tiene usuarios, clientes o métricas que lo respalden?',
    'Does the product have users, customers or metrics to back it?',
  ],
  '¿Factura de forma estable y su operación puede escalar?': [
    '¿Factura de forma estable y su operación puede escalar?',
    'Does it invoice steadily, and can its operation scale?',
  ],
  '¿Está lista para crédito, inversión o nuevas alianzas?': [
    '¿Está lista para crédito, inversión o nuevas alianzas?',
    'Is it ready for credit, investment or new partnerships?',
  ],
  '¿Está lista para pedir crédito, factoring o capital de trabajo?': [
    '¿Está lista para pedir crédito, factoring o capital de trabajo?',
    'Is it ready to apply for credit, factoring or working capital?',
  ],
  '¿Está lista para una ronda, un fondo concursable o una aceleradora?': [
    '¿Está lista para una ronda, un fondo concursable o una aceleradora?',
    'Is it ready for a funding round, a grant or an accelerator?',
  ],
  '¿Está lista para combinar deuda e inversión?': [
    '¿Está lista para combinar deuda e inversión?',
    'Is it ready to combine debt and investment?',
  ],

  // gaps
  'Partida registral verificada en SUNARP': [
    'Partida registral verificada en SUNARP',
    'Registry entry verified at SUNARP',
  ],
  'Representantes legales verificados': [
    'Representantes legales verificados',
    'Legal representatives verified',
  ],
  'Escritura de constitución verificada': [
    'Escritura de constitución verificada',
    'Articles of incorporation verified',
  ],
  'Fundadores y participaciones verificados': [
    'Fundadores y participaciones verificados',
    'Founders and shareholdings verified',
  ],
  'Situación tributaria consultada en la fuente': [
    'Situación tributaria consultada en la fuente',
    'Tax standing checked at the source',
  ],
  'Estado activo y habido consultado en SUNAT': [
    'Estado activo y habido consultado en SUNAT',
    'Active and locatable status checked at SUNAT',
  ],
  'Constancia de no adeudo coactivo': [
    'Constancia de no adeudo coactivo',
    'Certificate of no enforced tax debt',
  ],
  'Cap table y pacto de socios': [
    'Cap table y pacto de socios',
    'Cap table and shareholders’ agreement',
  ],
  'Titularidad de la propiedad intelectual': [
    'Titularidad de la propiedad intelectual',
    'Ownership of intellectual property',
  ],
  'Cap table actualizado': ['Cap table actualizado', 'Up-to-date cap table'],
  'Estados financieros o métricas de los últimos 12 meses': [
    'Estados financieros o métricas de los últimos 12 meses',
    'Financial statements or metrics for the last 12 months',
  ],
  'Ventas de los últimos 12 meses': [
    'Ventas de los últimos 12 meses',
    'Sales for the last 12 months',
  ],
  'Deuda reportada en el sistema financiero': [
    'Deuda reportada en el sistema financiero',
    'Debt reported in the financial system',
  ],
  'MRR y crecimiento mensual': ['MRR y crecimiento mensual', 'MRR and monthly growth'],
  'Burn rate y runway': ['Burn rate y runway', 'Burn rate and runway'],
  'Estados financieros de los últimos 2 años': [
    'Estados financieros de los últimos 2 años',
    'Financial statements for the last 2 years',
  ],
  'Clientes o métricas de tracción con respaldo': [
    'Clientes o métricas de tracción con respaldo',
    'Backed customers or traction metrics',
  ],
  'Facturación electrónica de los últimos 12 meses': [
    'Facturación electrónica de los últimos 12 meses',
    'E-invoicing for the last 12 months',
  ],
  'Concentración de clientes': ['Concentración de clientes', 'Customer concentration'],
  'Métricas de producto con respaldo': [
    'Métricas de producto con respaldo',
    'Backed product metrics',
  ],
  'Equipo y roles clave': ['Equipo y roles clave', 'Team and key roles'],
  'Principales clientes y contratos': [
    'Principales clientes y contratos',
    'Main customers and contracts',
  ],
  'Uso de fondos y plan a 12 meses': [
    'Uso de fondos y plan a 12 meses',
    'Use of funds and 12-month plan',
  ],
  'Uso de fondos, hitos y ronda buscada': [
    'Uso de fondos, hitos y ronda buscada',
    'Use of funds, milestones and target round',
  ],
  'Plan de expansión y uso de fondos': [
    'Plan de expansión y uso de fondos',
    'Expansion plan and use of funds',
  ],

  // evidence items
  'Constancia de inscripción': ['Constancia de inscripción', 'Registration certificate'],
  'Beneficiarios finales': ['Beneficiarios finales', 'Beneficial owners'],
  'Domicilio de la empresa': ['Domicilio de la empresa', 'Business address'],
  'Registro tributario (RUC)': ['Registro tributario (RUC)', 'Tax registration (RUC)'],
  'Dato sintético de prueba': ['Dato sintético de prueba', 'Synthetic test data'],
  'Indicado por la empresa, sin documento revisado': [
    'Indicado por la empresa, sin documento revisado',
    'Stated by the business, no document reviewed',
  ],
  'Revisión KYB aceptada': ['Revisión KYB aceptada', 'KYB review accepted'],
  'Revisión KYB en curso': ['Revisión KYB en curso', 'KYB review in progress'],
  'Revisión KYB rechazada': ['Revisión KYB rechazada', 'KYB review rejected'],
  'Verificador de prueba: solo revisa el formato, no consulta registros': [
    'Verificador de prueba: solo revisa el formato, no consulta registros',
    'Test verifier: it only checks the format and does not query any registry',
  ],
  'Decisión registrada; no indica qué se consultó en la fuente': [
    'Decisión registrada; no indica qué se consultó en la fuente',
    'Decision recorded; it does not say what was checked at the source',
  ],
  '{p0} de {p1} préstamos pagados a tiempo': [
    '{p0} de {p1} préstamos pagados a tiempo',
    '{p0} of {p1} loans repaid on time',
  ],
  'Leído del contrato en Stellar Testnet': [
    'Leído del contrato en Stellar Testnet',
    'Read from the contract on Stellar Testnet',
  ],
  'Ejemplo ilustrativo': ['Ejemplo ilustrativo', 'Illustrative example'],
  'Registro guardado, sin lectura on-chain': [
    'Registro guardado, sin lectura on-chain',
    'Stored record, not read on-chain',
  ],
};
