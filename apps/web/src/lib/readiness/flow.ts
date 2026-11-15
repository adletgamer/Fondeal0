import {
  DIMENSIONS,
  QUESTIONS,
  type AnswerCode,
  type Dimension,
  type ReadinessSegment,
  type StartupStage,
} from './questions';
import type { ReadinessAnswers } from './assessment';

/**
 * The diagnostic's screens as a pure state machine, so navigation rules are
 * tested without a browser. Answers live only in this client state until the
 * visitor chooses to register.
 */
export type FlowStage = 'intro' | 'segment' | 'question' | 'result';

export interface FlowState {
  stage: FlowStage;
  segment: ReadinessSegment | null;
  startupStage: StartupStage | null;
  /** Current question, 0-based. */
  index: number;
  answers: Partial<Record<Dimension, AnswerCode>>;
}

export type FlowAction =
  | { type: 'start' }
  | { type: 'chooseSegment'; segment: ReadinessSegment }
  | { type: 'chooseStage'; stage: StartupStage }
  | { type: 'confirmSegment' }
  | { type: 'answer'; code: AnswerCode }
  | { type: 'next' }
  | { type: 'back' }
  | { type: 'restart' };

export const INITIAL_FLOW: FlowState = {
  stage: 'intro',
  segment: null,
  startupStage: null,
  index: 0,
  answers: {},
};

export const TOTAL_QUESTIONS = QUESTIONS.length;

export const currentDimension = (state: FlowState): Dimension => QUESTIONS[state.index]!.dimension;

export function segmentReady(state: FlowState): boolean {
  if (state.segment === 'Business') return true;
  return state.segment === 'Startup' && state.startupStage !== null;
}

export function canContinue(state: FlowState): boolean {
  if (state.stage === 'segment') return segmentReady(state);
  if (state.stage === 'question') return state.answers[currentDimension(state)] !== undefined;
  return state.stage === 'intro';
}

export function completeAnswers(state: FlowState): ReadinessAnswers | null {
  return DIMENSIONS.every((d) => state.answers[d] !== undefined)
    ? (state.answers as ReadinessAnswers)
    : null;
}

export function flowReducer(state: FlowState, action: FlowAction): FlowState {
  switch (action.type) {
    case 'start':
      return state.stage === 'intro' ? { ...state, stage: 'segment' } : state;
    case 'chooseSegment':
      if (state.stage !== 'segment') return state;
      // Wording differs by segment, so earlier answers no longer apply.
      return state.segment === action.segment
        ? state
        : {
            ...state,
            segment: action.segment,
            startupStage: action.segment === 'Startup' ? state.startupStage : null,
            answers: {},
          };
    case 'chooseStage':
      return state.stage === 'segment' && state.segment === 'Startup'
        ? { ...state, startupStage: action.stage }
        : state;
    case 'confirmSegment':
      return state.stage === 'segment' && segmentReady(state)
        ? { ...state, stage: 'question', index: 0 }
        : state;
    case 'answer':
      return state.stage === 'question'
        ? { ...state, answers: { ...state.answers, [currentDimension(state)]: action.code } }
        : state;
    case 'next':
      if (state.stage !== 'question' || !canContinue(state)) return state;
      return state.index < TOTAL_QUESTIONS - 1
        ? { ...state, index: state.index + 1 }
        : { ...state, stage: 'result' };
    case 'back':
      if (state.stage === 'segment') return { ...state, stage: 'intro' };
      if (state.stage === 'question')
        return state.index > 0
          ? { ...state, index: state.index - 1 }
          : { ...state, stage: 'segment' };
      if (state.stage === 'result')
        return { ...state, stage: 'question', index: TOTAL_QUESTIONS - 1 };
      return state;
    case 'restart':
      return INITIAL_FLOW;
  }
}
