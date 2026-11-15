import { describe, expect, it } from 'vitest';
import {
  INITIAL_FLOW,
  TOTAL_QUESTIONS,
  canContinue,
  completeAnswers,
  flowReducer,
  type FlowAction,
  type FlowState,
} from './flow';

const run = (actions: FlowAction[], from: FlowState = INITIAL_FLOW) =>
  actions.reduce(flowReducer, from);

const toQuestions = (segment: 'Startup' | 'Business'): FlowAction[] => [
  { type: 'start' },
  { type: 'chooseSegment', segment },
  ...(segment === 'Startup' ? [{ type: 'chooseStage', stage: 'PreSeed' } as const] : []),
  { type: 'confirmSegment' },
];

describe('readiness flow', () => {
  it('starts on the introduction with no answers', () => {
    expect(INITIAL_FLOW).toMatchObject({ stage: 'intro', segment: null, answers: {} });
  });

  it('asks a startup for its stage before continuing; a business needs none', () => {
    const startup = run([{ type: 'start' }, { type: 'chooseSegment', segment: 'Startup' }]);
    expect(canContinue(startup)).toBe(false);
    expect(flowReducer(startup, { type: 'confirmSegment' }).stage).toBe('segment');
    const staged = flowReducer(startup, { type: 'chooseStage', stage: 'Revenue' });
    expect(canContinue(staged)).toBe(true);
    expect(flowReducer(staged, { type: 'confirmSegment' })).toMatchObject({
      stage: 'question',
      index: 0,
    });

    const business = run(toQuestions('Business'));
    expect(business).toMatchObject({ stage: 'question', startupStage: null });
  });

  it('clears the stage and answers when the segment changes', () => {
    const s = run([
      ...toQuestions('Startup'),
      { type: 'answer', code: 'organized' },
      { type: 'back' },
      { type: 'chooseSegment', segment: 'Business' },
    ]);
    expect(s).toMatchObject({
      stage: 'segment',
      segment: 'Business',
      startupStage: null,
      answers: {},
    });
  });

  it('requires an answer on every question and moves through all six', () => {
    let s = run(toQuestions('Business'));
    expect(canContinue(s)).toBe(false);
    expect(flowReducer(s, { type: 'next' }).index).toBe(0);
    for (let i = 0; i < TOTAL_QUESTIONS; i++) {
      expect(s).toMatchObject({ stage: 'question', index: i });
      s = run([{ type: 'answer', code: 'partial' }, { type: 'next' }], s);
    }
    expect(s.stage).toBe('result');
    expect(completeAnswers(s)).not.toBeNull();
  });

  it('goes back one question, keeping the answer, then to the segment screen', () => {
    const s = run([
      ...toQuestions('Startup'),
      { type: 'answer', code: 'not_yet' },
      { type: 'next' },
      { type: 'back' },
    ]);
    expect(s).toMatchObject({ stage: 'question', index: 0, answers: { identity: 'not_yet' } });
    expect(flowReducer(s, { type: 'back' }).stage).toBe('segment');
    expect(run([{ type: 'back' }, { type: 'back' }], s).stage).toBe('intro');
  });

  it('returns from the result to the last question, and restarts from scratch', () => {
    let s = run(toQuestions('Business'));
    for (let i = 0; i < TOTAL_QUESTIONS; i++)
      s = run([{ type: 'answer', code: 'organized' }, { type: 'next' }], s);
    expect(flowReducer(s, { type: 'back' })).toMatchObject({ stage: 'question', index: 5 });
    expect(flowReducer(s, { type: 'restart' })).toEqual(INITIAL_FLOW);
  });

  it('ignores actions that do not belong to the current screen', () => {
    expect(flowReducer(INITIAL_FLOW, { type: 'answer', code: 'organized' })).toBe(INITIAL_FLOW);
    expect(flowReducer(INITIAL_FLOW, { type: 'next' })).toBe(INITIAL_FLOW);
    expect(
      flowReducer(run([{ type: 'start' }, { type: 'chooseSegment', segment: 'Business' }]), {
        type: 'chooseStage',
        stage: 'PreSeed',
      }).startupStage,
    ).toBeNull();
  });
});
