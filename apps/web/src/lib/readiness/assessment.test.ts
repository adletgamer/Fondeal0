import { describe, expect, it } from 'vitest';
import {
  MAX_SCORE,
  READINESS_VERSION,
  answerValue,
  bandFor,
  parseReadinessSubmission,
  scoreAssessment,
  type ReadinessAnswers,
} from './assessment';
import {
  ANSWER_CODES,
  DIMENSIONS,
  MAINTENANCE_RECOMMENDATIONS,
  QUESTIONS,
  RECOMMENDATIONS,
  waitlistProfileFor,
  type AnswerCode,
} from './questions';

const all = (code: AnswerCode) =>
  Object.fromEntries(DIMENSIONS.map((d) => [d, code])) as ReadinessAnswers;

describe('answer values', () => {
  it('maps every answer option to 0, 1 or 2', () => {
    expect(ANSWER_CODES.map(answerValue)).toEqual([0, 1, 2]);
  });
});

describe('scoreAssessment', () => {
  it('scores the minimum and maximum', () => {
    expect(scoreAssessment('Business', all('not_yet'))).toMatchObject({
      score: 0,
      band: 'ToOrganize',
    });
    expect(scoreAssessment('Business', all('organized'))).toMatchObject({
      score: MAX_SCORE,
      band: 'Structured',
    });
    expect(MAX_SCORE).toBe(12);
  });

  it.each([
    [0, 'ToOrganize'],
    [4, 'ToOrganize'],
    [5, 'Consolidating'],
    [8, 'Consolidating'],
    [9, 'Structured'],
    [12, 'Structured'],
  ] as const)('puts score %i in band %s', (score, band) => {
    expect(bandFor(score)).toBe(band);
  });

  it('rejects scores outside 0–12', () => {
    expect(() => bandFor(-1)).toThrow(RangeError);
    expect(() => bandFor(13)).toThrow(RangeError);
    expect(() => bandFor(4.5)).toThrow(RangeError);
  });

  it('reports all six dimensions in question order', () => {
    const r = scoreAssessment('Startup', all('partial'));
    expect(r.dimensions.map((d) => d.dimension)).toEqual(QUESTIONS.map((q) => q.dimension));
    expect(r).toMatchObject({ score: 6, band: 'Consolidating', version: READINESS_VERSION });
  });

  it('picks the two weakest dimensions, breaking ties by question order', () => {
    const answers: ReadinessAnswers = {
      identity: 'organized',
      evidence: 'partial',
      finance: 'not_yet',
      provenance: 'partial',
      presentation: 'not_yet',
      maintenance: 'organized',
    };
    const r = scoreAssessment('Business', answers);
    expect(r.priorities).toEqual(['finance', 'presentation']);
    expect(r.recommendations).toEqual([
      RECOMMENDATIONS.finance.Business,
      RECOMMENDATIONS.presentation.Business,
    ]);
  });

  it('writes recommendations for the segment', () => {
    const answers = { ...all('organized'), identity: 'not_yet', provenance: 'partial' } as const;
    expect(scoreAssessment('Startup', answers).recommendations).toEqual([
      RECOMMENDATIONS.identity.Startup,
      RECOMMENDATIONS.provenance.Startup,
    ]);
    expect(scoreAssessment('Business', answers).recommendations).toEqual([
      RECOMMENDATIONS.identity.Business,
      RECOMMENDATIONS.provenance.Business,
    ]);
  });

  it('gives maintenance advice when every dimension is organized', () => {
    const r = scoreAssessment('Startup', all('organized'));
    expect(r.priorities).toEqual([]);
    expect(r.recommendations).toEqual([...MAINTENANCE_RECOMMENDATIONS.Startup]);
  });

  it('pairs a single remaining gap with maintenance advice', () => {
    const r = scoreAssessment('Business', { ...all('organized'), evidence: 'partial' });
    expect(r.priorities).toEqual(['evidence']);
    expect(r.recommendations).toEqual([
      RECOMMENDATIONS.evidence.Business,
      MAINTENANCE_RECOMMENDATIONS.Business[0],
    ]);
  });

  it('is deterministic', () => {
    const answers = { ...all('partial'), finance: 'not_yet' } as const;
    expect(scoreAssessment('Startup', answers)).toEqual(scoreAssessment('Startup', answers));
  });
});

describe('question content', () => {
  it('words every question differently for startups and businesses', () => {
    for (const q of QUESTIONS) {
      expect(q.prompt.Startup).toMatch(/^¿.+\?$/);
      expect(q.prompt.Business).toMatch(/^¿.+\?$/);
      expect(q.prompt.Startup).not.toBe(q.prompt.Business);
      expect(Object.keys(q.answers)).toEqual([...ANSWER_CODES]);
    }
    expect(QUESTIONS[0]!.prompt.Startup).toContain('startup');
    expect(QUESTIONS[0]!.prompt.Business).toContain('negocio');
  });

  it('words the provenance question about sources, not centralization', () => {
    const q = QUESTIONS.find((item) => item.dimension === 'provenance')!;
    expect(q.answers.organized).toContain('declarado');
    expect(q.answers.organized).not.toContain('centralizado');
  });

  it('never describes itself as a score, a verification or an approval', () => {
    const text = JSON.stringify([QUESTIONS, RECOMMENDATIONS, MAINTENANCE_RECOMMENDATIONS]);
    expect(text).not.toMatch(/puntaje|score|aprobad|verificad|certificad|calificaci/i);
  });

  it('maps profiles onto the existing waitlist enum', () => {
    expect(waitlistProfileFor('Business', null)).toBe('Mype');
    expect(waitlistProfileFor('Startup', 'PreIncorporation')).toBe('StartupPreSeed');
    expect(waitlistProfileFor('Startup', 'PreSeed')).toBe('StartupPreSeed');
    expect(waitlistProfileFor('Startup', 'Revenue')).toBe('StartupRevenue');
  });
});

describe('parseReadinessSubmission', () => {
  const valid = {
    version: READINESS_VERSION,
    segment: 'Startup',
    stage: 'PreSeed',
    answers: all('partial'),
  };

  it('accepts a complete, current submission', () => {
    expect(parseReadinessSubmission(valid)).toEqual({
      segment: 'Startup',
      stage: 'PreSeed',
      answers: all('partial'),
    });
    expect(parseReadinessSubmission({ ...valid, segment: 'Business', stage: '' })).toMatchObject({
      segment: 'Business',
      stage: null,
    });
  });

  it.each([
    ['an old version', { ...valid, version: 'brc-v0' }],
    ['a missing version', { ...valid, version: undefined }],
    ['an unknown segment', { ...valid, segment: 'Investor' }],
    ['a startup without stage', { ...valid, stage: null }],
    ['an unknown stage', { ...valid, stage: 'SeriesB' }],
    ['a business with a stage', { ...valid, segment: 'Business', stage: 'PreSeed' }],
    ['a missing answer', { ...valid, answers: { ...all('partial'), finance: undefined } }],
    ['an extra key', { ...valid, answers: { ...all('partial'), revenue: 'organized' } }],
    ['an unknown code', { ...valid, answers: { ...all('partial'), finance: 'excellent' } }],
    ['a numeric value', { ...valid, answers: { ...all('partial'), finance: 2 } }],
    ['an array', { ...valid, answers: ['partial'] }],
    ['no answers', { ...valid, answers: null }],
  ])('rejects %s', (_label, input) => {
    expect(parseReadinessSubmission(input as typeof valid)).toBeNull();
  });
});
