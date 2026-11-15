import {
  ANSWER_CODES,
  DIMENSIONS,
  MAINTENANCE_RECOMMENDATIONS,
  QUESTIONS,
  READINESS_SEGMENTS,
  RECOMMENDATIONS,
  STARTUP_STAGES,
  type AnswerCode,
  type Dimension,
  type ReadinessBand,
  type ReadinessSegment,
  type StartupStage,
} from './questions';

/**
 * Business Readiness Check — scoring. Pure and deterministic: the browser uses
 * it to show the result and the server runs it again on whatever it receives,
 * so a tampered payload can never store a result the answers do not produce.
 *
 * It measures how organized a business says its information is. It is not a
 * credit score, a KYB check or a financing decision, and nothing here may
 * feed one. The band thresholds are product heuristics, not validated
 * benchmarks.
 */
export const READINESS_VERSION = 'brc-v1';

export const MAX_SCORE = DIMENSIONS.length * 2;

export type ReadinessAnswers = Record<Dimension, AnswerCode>;

export interface DimensionResult {
  dimension: Dimension;
  answer: AnswerCode;
  value: 0 | 1 | 2;
}

export interface ReadinessResult {
  version: typeof READINESS_VERSION;
  segment: ReadinessSegment;
  /** Internal only. The interface shows the band, not this number. */
  score: number;
  band: ReadinessBand;
  dimensions: DimensionResult[];
  /** The two dimensions to work on first, or empty when all are organized. */
  priorities: Dimension[];
  recommendations: [string, string];
}

export const answerValue = (code: AnswerCode): 0 | 1 | 2 => ANSWER_CODES.indexOf(code) as 0 | 1 | 2;

/** 0–4, 5–8, 9–12. */
export function bandFor(score: number): ReadinessBand {
  if (!Number.isInteger(score) || score < 0 || score > MAX_SCORE) {
    throw new RangeError(`score out of range: ${score}`);
  }
  if (score <= 4) return 'ToOrganize';
  if (score <= 8) return 'Consolidating';
  return 'Structured';
}

export function scoreAssessment(
  segment: ReadinessSegment,
  answers: ReadinessAnswers,
): ReadinessResult {
  const dimensions: DimensionResult[] = QUESTIONS.map((q) => ({
    dimension: q.dimension,
    answer: answers[q.dimension],
    value: answerValue(answers[q.dimension]),
  }));
  const score = dimensions.reduce((sum, d) => sum + d.value, 0);

  // Weakest first; ties keep question order, so the same answers always
  // produce the same priorities.
  const open = dimensions
    .map((d, order) => ({ ...d, order }))
    .filter((d) => d.value < 2)
    .sort((a, b) => a.value - b.value || a.order - b.order)
    .slice(0, 2);

  let priorities: Dimension[];
  let recommendations: [string, string];
  if (open.length === 0) {
    priorities = [];
    recommendations = [...MAINTENANCE_RECOMMENDATIONS[segment]];
  } else if (open.length === 1) {
    // One gap left: work on it, then keep the rest current.
    priorities = [open[0]!.dimension];
    recommendations = [
      RECOMMENDATIONS[open[0]!.dimension][segment],
      MAINTENANCE_RECOMMENDATIONS[segment][0],
    ];
  } else {
    priorities = [open[0]!.dimension, open[1]!.dimension];
    recommendations = [
      RECOMMENDATIONS[open[0]!.dimension][segment],
      RECOMMENDATIONS[open[1]!.dimension][segment],
    ];
  }

  return {
    version: READINESS_VERSION,
    segment,
    score,
    band: bandFor(score),
    dimensions,
    priorities,
    recommendations,
  };
}

export interface ReadinessSubmission {
  segment: ReadinessSegment;
  stage: StartupStage | null;
  answers: ReadinessAnswers;
}

const isOneOf = <T extends string>(list: readonly T[], value: unknown): value is T =>
  typeof value === 'string' && (list as readonly string[]).includes(value);

/**
 * Untrusted input → a complete, valid submission, or null. Requires the
 * current version, every dimension exactly once with a known code, no extra
 * keys, and a stage only (and always) for startups.
 */
export function parseReadinessSubmission(input: {
  version: unknown;
  segment: unknown;
  stage: unknown;
  answers: unknown;
}): ReadinessSubmission | null {
  if (input.version !== READINESS_VERSION) return null;
  if (!isOneOf(READINESS_SEGMENTS, input.segment)) return null;
  const segment = input.segment;

  let stage: StartupStage | null = null;
  if (segment === 'Startup') {
    if (!isOneOf(STARTUP_STAGES, input.stage)) return null;
    stage = input.stage;
  } else if (input.stage !== null && input.stage !== undefined && input.stage !== '') {
    return null;
  }

  const raw = input.answers;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length !== DIMENSIONS.length) return null;
  const answers = {} as ReadinessAnswers;
  for (const [key, value] of entries) {
    if (!isOneOf(DIMENSIONS, key) || !isOneOf(ANSWER_CODES, value)) return null;
    answers[key] = value;
  }
  if (DIMENSIONS.some((d) => !(d in answers))) return null;
  return { segment, stage, answers };
}
