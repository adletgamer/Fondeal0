import { KybStatus } from '@fondealo/types';
import type { DataSource } from './data/opportunities';

/**
 * Readiness view of the Business Passport (ADR-0013): five dimensions, each
 * backed by evidence that carries a provenance level, plus the gaps and the
 * roadmap derived from what is missing.
 *
 * This is a *read model* over the data Fondealo already holds. It never
 * upgrades a provenance level: self-declared items stay `declared`, the
 * sandbox KYB check is shown as a format check only, and repayments count as
 * on-chain behaviour only when they were read from the chain.
 */

export type BusinessProfile = 'mype' | 'startup' | 'growth_sme';

export type ProvenanceLevel =
  'declared' | 'document' | 'source_verified' | 'third_party_attested' | 'onchain_behavior';

export const PROVENANCE_ORDER: ProvenanceLevel[] = [
  'declared',
  'document',
  'source_verified',
  'third_party_attested',
  'onchain_behavior',
];

export const PROVENANCE_LABEL: Record<ProvenanceLevel, string> = {
  declared: 'Declarado por la empresa',
  document: 'Documento adjunto',
  source_verified: 'Verificado en la fuente',
  third_party_attested: 'Certificado por un tercero',
  onchain_behavior: 'Comportamiento on-chain',
};

export const PROFILE_LABEL: Record<BusinessProfile, string> = {
  mype: 'MYPE',
  startup: 'Startup',
  growth_sme: 'Pyme en crecimiento',
};

export type DimensionId = 'identity' | 'compliance' | 'financial' | 'operations' | 'growth';

export interface EvidenceItem {
  label: string;
  /** `null` when the item exists but proves nothing about the business (format check, sample). */
  level: ProvenanceLevel | null;
  note?: string;
}

export interface DimensionReadiness {
  id: DimensionId;
  title: string;
  question: string;
  items: EvidenceItem[];
  /** Strongest provenance level present, or `null` when there is no evidence yet. */
  strongest: ProvenanceLevel | null;
  gaps: string[];
}

export interface RoadmapStep {
  title: string;
  dimension: string;
}

export interface PassportReadiness {
  profile: BusinessProfile | null;
  dimensions: DimensionReadiness[];
  roadmap: RoadmapStep[];
  /** Dimensions with at least one item at a provenance level. */
  dimensionsWithEvidence: number;
}

export interface EvidenceRecord {
  kind: string;
  status: string;
  sourceType: string;
}

export interface ReadinessInput {
  profile: BusinessProfile | null;
  source: Exclude<DataSource, 'unavailable'>;
  kybStatus: KybStatus;
  kybProvider: string | null;
  evidence: EvidenceRecord[];
  loansTotal: number;
  loansRepaid: number;
}

const EVIDENCE_LABEL: Record<string, { label: string; dimension: DimensionId }> = {
  registration: { label: 'Constancia de inscripción', dimension: 'identity' },
  ownership: { label: 'Beneficiarios finales', dimension: 'identity' },
  address: { label: 'Domicilio de la empresa', dimension: 'identity' },
  'tax-id': { label: 'Registro tributario (RUC)', dimension: 'compliance' },
};

type GapsByProfile = Record<BusinessProfile | 'unknown', string[]>;

const DIMENSIONS: {
  id: DimensionId;
  title: string;
  question: Record<BusinessProfile | 'unknown', string>;
  gaps: GapsByProfile;
}[] = [
  {
    id: 'identity',
    title: 'Identidad empresarial',
    question: {
      unknown: '¿La empresa existe legalmente y sabemos quién la controla?',
      mype: '¿La empresa existe legalmente y sabemos quién la controla?',
      startup: '¿La sociedad está constituida y sabemos quiénes son los fundadores?',
      growth_sme: '¿La empresa existe legalmente y sabemos quién la controla?',
    },
    gaps: {
      unknown: ['Partida registral verificada en SUNARP', 'Representantes legales verificados'],
      mype: ['Partida registral verificada en SUNARP', 'Representantes legales verificados'],
      startup: ['Escritura de constitución verificada', 'Fundadores y participaciones verificados'],
      growth_sme: ['Partida registral verificada en SUNARP', 'Representantes legales verificados'],
    },
  },
  {
    id: 'compliance',
    title: 'Cumplimiento',
    question: {
      unknown: '¿Está al día con sus obligaciones tributarias y legales?',
      mype: '¿Está activa y habida en SUNAT y sin deuda coactiva?',
      startup: '¿Su estructura societaria, cap table y propiedad intelectual están en orden?',
      growth_sme: '¿Está al día en SUNAT y tiene su estructura societaria en orden?',
    },
    gaps: {
      unknown: ['Situación tributaria consultada en la fuente'],
      mype: ['Estado activo y habido consultado en SUNAT', 'Constancia de no adeudo coactivo'],
      startup: ['Cap table y pacto de socios', 'Titularidad de la propiedad intelectual'],
      growth_sme: ['Estado activo y habido consultado en SUNAT', 'Cap table actualizado'],
    },
  },
  {
    id: 'financial',
    title: 'Salud financiera',
    question: {
      unknown: '¿Tiene capacidad de pago o recursos para operar?',
      mype: '¿Sus ventas y márgenes alcanzan para pagar una deuda?',
      startup: '¿Cuánto runway tiene y cómo evolucionan sus métricas unitarias?',
      growth_sme: '¿Sus flujos sostienen el crecimiento que busca?',
    },
    gaps: {
      unknown: ['Estados financieros o métricas de los últimos 12 meses'],
      mype: ['Ventas de los últimos 12 meses', 'Deuda reportada en el sistema financiero'],
      startup: ['MRR y crecimiento mensual', 'Burn rate y runway'],
      growth_sme: [
        'Estados financieros de los últimos 2 años',
        'Deuda reportada en el sistema financiero',
      ],
    },
  },
  {
    id: 'operations',
    title: 'Operación y tracción',
    question: {
      unknown: '¿Tiene clientes reales y actividad sostenida?',
      mype: '¿Factura de forma estable y a varios clientes?',
      startup: '¿El producto tiene usuarios, clientes o métricas que lo respalden?',
      growth_sme: '¿Factura de forma estable y su operación puede escalar?',
    },
    gaps: {
      unknown: ['Clientes o métricas de tracción con respaldo'],
      mype: ['Facturación electrónica de los últimos 12 meses', 'Concentración de clientes'],
      startup: ['Métricas de producto con respaldo', 'Equipo y roles clave'],
      growth_sme: [
        'Facturación electrónica de los últimos 12 meses',
        'Principales clientes y contratos',
      ],
    },
  },
  {
    id: 'growth',
    title: 'Preparación para crecer',
    question: {
      unknown: '¿Está lista para crédito, inversión o nuevas alianzas?',
      mype: '¿Está lista para pedir crédito, factoring o capital de trabajo?',
      startup: '¿Está lista para una ronda, un fondo concursable o una aceleradora?',
      growth_sme: '¿Está lista para combinar deuda e inversión?',
    },
    gaps: {
      unknown: ['Uso de fondos y plan a 12 meses'],
      mype: ['Uso de fondos y plan a 12 meses'],
      startup: ['Uso de fondos, hitos y ronda buscada'],
      growth_sme: ['Plan de expansión y uso de fondos'],
    },
  },
];

function strongestOf(items: EvidenceItem[]): ProvenanceLevel | null {
  let best = -1;
  for (const it of items) {
    if (it.level) best = Math.max(best, PROVENANCE_ORDER.indexOf(it.level));
  }
  return best >= 0 ? PROVENANCE_ORDER[best]! : null;
}

function levelFor(record: EvidenceRecord): EvidenceItem['level'] {
  if (record.sourceType === 'synthetic') return null;
  if (record.status === 'Declared') return 'declared';
  return null;
}

export function buildPassportReadiness(input: ReadinessInput): PassportReadiness {
  const key = input.profile ?? 'unknown';
  const isSample = input.source === 'demo';

  const items: Record<DimensionId, EvidenceItem[]> = {
    identity: [],
    compliance: [],
    financial: [],
    operations: [],
    growth: [],
  };

  for (const record of input.evidence) {
    const meta = EVIDENCE_LABEL[record.kind];
    if (!meta) continue;
    const level = isSample ? null : levelFor(record);
    items[meta.dimension].push({
      label: meta.label,
      level,
      note:
        record.sourceType === 'synthetic'
          ? 'Dato sintético de prueba'
          : level === 'declared'
            ? 'Indicado por la empresa, sin documento revisado'
            : undefined,
    });
  }

  if (input.kybStatus !== KybStatus.None) {
    const sandbox = !input.kybProvider || input.kybProvider === 'sandbox';
    items.identity.push({
      label:
        input.kybStatus === KybStatus.Accepted
          ? 'Revisión KYB aceptada'
          : input.kybStatus === KybStatus.Processing
            ? 'Revisión KYB en curso'
            : 'Revisión KYB rechazada',
      level: null,
      note: sandbox
        ? 'Verificador de prueba: solo revisa el formato, no consulta registros'
        : 'Decisión registrada; no indica qué se consultó en la fuente',
    });
  }

  if (input.loansTotal > 0) {
    items.operations.push({
      label: `${input.loansRepaid} de ${input.loansTotal} préstamos pagados a tiempo`,
      level: input.source === 'chain' ? 'onchain_behavior' : null,
      note:
        input.source === 'chain'
          ? 'Leído del contrato en Stellar Testnet'
          : isSample
            ? 'Ejemplo ilustrativo'
            : 'Registro guardado, sin lectura on-chain',
    });
  }

  const dimensions: DimensionReadiness[] = DIMENSIONS.map((d) => ({
    id: d.id,
    title: d.title,
    question: d.question[key],
    items: items[d.id],
    strongest: strongestOf(items[d.id]),
    gaps: d.gaps[key],
  }));

  // Roadmap: confirm the profile first (it changes every question), then the
  // first gap of each dimension, weakest dimensions first.
  const roadmap: RoadmapStep[] = [];
  if (!input.profile) {
    roadmap.push({ title: 'Confirmar si tu empresa es MYPE o startup', dimension: 'Perfil' });
  }
  const byWeakness = [...dimensions].sort(
    (a, b) =>
      (a.strongest ? PROVENANCE_ORDER.indexOf(a.strongest) : -1) -
      (b.strongest ? PROVENANCE_ORDER.indexOf(b.strongest) : -1),
  );
  for (const d of byWeakness) {
    const gap = d.gaps[0];
    if (gap) roadmap.push({ title: gap, dimension: d.title });
  }

  return {
    profile: input.profile,
    dimensions,
    roadmap: roadmap.slice(0, 5),
    dimensionsWithEvidence: dimensions.filter((d) => d.strongest).length,
  };
}
