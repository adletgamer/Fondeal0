/**
 * Business Readiness Check — content. Isomorphic: the client renders it and
 * the server validates against the same codes. Copy is es-PE. Every answer is
 * a fixed code; there is no free text anywhere in the diagnostic.
 *
 * Changing questions, answers or bands changes what a stored result means, so
 * bump READINESS_VERSION in assessment.ts whenever this file changes meaning.
 */

export const READINESS_SEGMENTS = ['Startup', 'Business'] as const;
export type ReadinessSegment = (typeof READINESS_SEGMENTS)[number];

/** Asked only to startups; a profile attribute, never scored. */
export const STARTUP_STAGES = ['PreIncorporation', 'PreSeed', 'Revenue'] as const;
export type StartupStage = (typeof STARTUP_STAGES)[number];

export const DIMENSIONS = [
  'identity',
  'evidence',
  'finance',
  'provenance',
  'presentation',
  'maintenance',
] as const;
export type Dimension = (typeof DIMENSIONS)[number];

/** Stored codes. Values 0, 1 and 2 in that order. */
export const ANSWER_CODES = ['not_yet', 'partial', 'organized'] as const;
export type AnswerCode = (typeof ANSWER_CODES)[number];

export const READINESS_BANDS = ['ToOrganize', 'Consolidating', 'Structured'] as const;
export type ReadinessBand = (typeof READINESS_BANDS)[number];

export const SEGMENT_OPTIONS: Record<
  ReadinessSegment,
  { title: string; examples: readonly string[] }
> = {
  Startup: {
    title: 'Startup',
    examples: ['Proyecto pre-incorporación', 'Pre-seed / Seed', 'Startup con ingresos'],
  },
  Business: {
    title: 'Business',
    examples: ['MYPE', 'Pequeña o mediana empresa', 'Negocio establecido'],
  },
};

export const STARTUP_STAGE_LABELS: Record<StartupStage, string> = {
  PreIncorporation: 'Proyecto pre-incorporación',
  PreSeed: 'Pre-seed / Seed, sin ingresos todavía',
  Revenue: 'Startup con ingresos',
};

/** Maps the diagnostic profile onto the existing WaitlistProfile enum. */
export function waitlistProfileFor(
  segment: ReadinessSegment,
  stage: StartupStage | null,
): 'StartupPreSeed' | 'StartupRevenue' | 'Mype' {
  if (segment === 'Business') return 'Mype';
  return stage === 'Revenue' ? 'StartupRevenue' : 'StartupPreSeed';
}

const SCALE: Record<AnswerCode, string> = {
  not_yet: 'Todavía no está organizado',
  partial: 'Existe, pero está disperso o parcialmente actualizado',
  organized: 'Está centralizado y actualizado',
};

/** Q4 is about where a figure comes from, not about where a file lives. */
const PROVENANCE_SCALE: Record<AnswerCode, string> = {
  not_yet: 'Todavía no distingo lo declarado de lo respaldado',
  partial: 'Lo distingo en algunos datos, pero no de forma sistemática',
  organized: 'Cada dato indica si es declarado o tiene un respaldo identificable',
};

export interface Question {
  dimension: Dimension;
  /** Short name of the dimension, used in the result. */
  label: string;
  prompt: Record<ReadinessSegment, string>;
  answers: Record<AnswerCode, string>;
}

export const QUESTIONS: readonly Question[] = [
  {
    dimension: 'identity',
    label: 'Identidad empresarial',
    prompt: {
      Startup:
        '¿Tienes centralizada la información básica de identidad y estructura de tu proyecto o startup?',
      Business:
        '¿Tienes centralizada la información básica de identidad y documentación de tu negocio?',
    },
    answers: SCALE,
  },
  {
    dimension: 'evidence',
    label: 'Evidencia de actividad',
    prompt: {
      Startup:
        '¿Puedes respaldar la actividad de tu startup con evidencia de ventas, usuarios, pilotos, contratos o hitos?',
      Business:
        '¿Puedes organizar evidencia de tus operaciones, como ventas, facturas, contratos o comprobantes?',
    },
    answers: SCALE,
  },
  {
    dimension: 'finance',
    label: 'Información financiera',
    prompt: {
      Startup:
        '¿Tienes organizada y actualizada la información financiera de tu startup, como ingresos, gastos y proyecciones?',
      Business:
        '¿Tienes organizada y actualizada la información de ventas, costos y flujo de caja de tu negocio?',
    },
    answers: SCALE,
  },
  {
    dimension: 'provenance',
    label: 'Origen de la información',
    prompt: {
      Startup:
        '¿Puedes distinguir qué métricas son declaradas por el equipo y cuáles tienen respaldo documental o una fuente identificable?',
      Business:
        '¿Puedes distinguir los datos declarados de aquellos respaldados por facturas, contratos, comprobantes u otras fuentes?',
    },
    answers: PROVENANCE_SCALE,
  },
  {
    dimension: 'presentation',
    label: 'Presentación empresarial',
    prompt: {
      Startup:
        '¿Tienes un perfil empresarial o data room estructurado para presentar tu startup ante aceleradoras, aliados o potenciales inversores?',
      Business:
        '¿Tienes un perfil empresarial organizado para presentar tu negocio ante proveedores, aliados o entidades?',
    },
    answers: SCALE,
  },
  {
    dimension: 'maintenance',
    label: 'Actualización de la información',
    prompt: {
      Startup: '¿Tienes un proceso definido para actualizar documentos, métricas y evidencias?',
      Business:
        '¿Tienes un proceso definido para actualizar la información y documentación de tu negocio?',
    },
    answers: SCALE,
  },
];

/** How each dimension reads in the result; words, never a score. */
export const LEVEL_LABELS: Record<AnswerCode, string> = {
  not_yet: 'Por organizar',
  partial: 'Parcial',
  organized: 'Organizado',
};

export const RECOMMENDATIONS: Record<Dimension, Record<ReadinessSegment, string>> = {
  identity: {
    Startup:
      'Reúne en un solo lugar la identidad y estructura de tu startup: constitución o acuerdo de fundadores, socios y roles.',
    Business:
      'Reúne en un solo lugar la documentación básica de tu negocio: constitución, representante, licencias y datos tributarios.',
  },
  evidence: {
    Startup:
      'Lleva un registro de hitos con su respaldo: ventas, usuarios, pilotos o contratos, cada uno con fecha y fuente.',
    Business:
      'Ordena por mes tus comprobantes de venta, facturas y contratos para poder mostrar tu actividad cuando te la pidan.',
  },
  finance: {
    Startup:
      'Mantén un resumen mensual de ingresos y gastos, y separa las proyecciones de los resultados reales.',
    Business:
      'Lleva un registro mensual de ventas, costos y flujo de caja, y actualízalo al cierre de cada mes.',
  },
  provenance: {
    Startup:
      'Marca qué métricas son estimaciones del equipo y cuáles tienen respaldo documental o una fuente identificable.',
    Business:
      'Diferencia la información declarada de la respaldada: anota junto a cada dato de dónde sale (factura, contrato, extracto o estimación).',
  },
  presentation: {
    Startup:
      'Prepara un perfil o data room con lo esencial (equipo, tracción, finanzas y documentos), siempre en el mismo orden.',
    Business:
      'Arma un perfil de tu negocio con lo que suelen pedir proveedores y entidades: identidad, actividad y referencias.',
  },
  maintenance: {
    Startup:
      'Define una fecha fija al mes para actualizar documentos, métricas y evidencias, y quién se encarga.',
    Business:
      'Define una fecha fija al mes para actualizar la información y documentación de tu negocio, y quién se encarga.',
  },
};

/** When every dimension is already organized: keep it that way. */
export const MAINTENANCE_RECOMMENDATIONS: Record<ReadinessSegment, readonly [string, string]> = {
  Startup: [
    'Revisa cada trimestre que tus documentos, métricas y evidencias sigan vigentes.',
    'Registra la fuente de cada dato nuevo para que tu información siga siendo verificable.',
  ],
  Business: [
    'Revisa cada trimestre que tu documentación y tus registros sigan vigentes.',
    'Registra la fuente de cada dato nuevo para que tu información siga siendo verificable.',
  ],
};

export const BAND_COPY: Record<
  ReadinessBand,
  { title: string; body: Record<ReadinessSegment, string> }
> = {
  ToOrganize: {
    title: 'Tu información está por organizar.',
    body: {
      Startup:
        'Hoy buena parte de la información de tu startup vive en archivos sueltos, chats o en la memoria del equipo. Ordenarla te permitirá responder rápido cuando una aceleradora o un aliado te la pida.',
      Business:
        'Hoy buena parte de la información de tu negocio vive en archivos sueltos o en papel. Ordenarla te permitirá responder rápido cuando un proveedor, aliado o entidad te la pida.',
    },
  },
  Consolidating: {
    title: 'Tu información está en proceso de consolidación.',
    body: {
      Startup:
        'Tienes elementos importantes de tu startup organizados, pero todavía hay oportunidades para centralizar y presentar mejor la evidencia de tu actividad.',
      Business:
        'Tienes elementos importantes de tu negocio organizados, pero todavía hay oportunidades para centralizar y presentar mejor la evidencia de tu actividad.',
    },
  },
  Structured: {
    title: 'Tu información está estructurada.',
    body: {
      Startup:
        'La información de tu startup está ordenada y al día. El reto ahora es mantenerla así y mostrar con claridad qué está respaldado.',
      Business:
        'La información de tu negocio está ordenada y al día. El reto ahora es mantenerla así y mostrar con claridad qué está respaldado.',
    },
  },
};

export const PASSPORT_COPY: Record<ReadinessSegment, string> = {
  Startup:
    'Para tu startup: un perfil que separa lo declarado de lo respaldado, listo para compartir con aceleradoras, aliados o potenciales inversores cuando tú lo decidas.',
  Business:
    'Para tu negocio: un perfil ordenado que puedes compartir con proveedores, aliados o entidades cuando lo necesites.',
};

export const READINESS_DISCLAIMER =
  'Este diagnóstico es una autoevaluación orientativa basada exclusivamente en tus respuestas. No constituye una auditoría, verificación KYB, evaluación crediticia, aprobación de financiamiento ni certificación empresarial.';
