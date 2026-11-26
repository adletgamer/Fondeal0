import { adminEnv, separationMode } from '../env';
import type { DecisionInput } from './decision';
import type { Actor, CaseStatus } from './types';

/** What a reviewer may send. Everything else is decided by the server. */
export type ClientDecisionRequest = Pick<
  DecisionInput,
  'kind' | 'checklist' | 'reasonCodes' | 'note'
>;

/** Facts the server resolves itself: the session's staff row and the stored case. */
export interface ServerDecisionFacts {
  /** From the verified session and its `StaffMember` row, including `personId`. */
  actor: Actor;
  from: CaseStatus;
  preparedBy: string | null;
  /** `StaffMember.personId` of `preparedBy`, read from the database. */
  preparedByPersonId: string | null;
  /**
   * `KybSubmission.provider`. The single-operator exception only ever applies
   * to synthetic `sandbox` submissions, as PostgreSQL also enforces
   * (`KybDecision_solo_requires_sandbox`).
   */
  submissionProvider?: string;
}

/**
 * Builds the input `validateDecision` sees when recording a real decision.
 * Identity, the preparer's human identity, the separation mode and the policy
 * environment never come from the request: a client that sends
 * `separation: 'solo'`, another `preparedBy` or a `personId` is ignored.
 */
export function serverDecisionInput(
  request: ClientDecisionRequest,
  facts: ServerDecisionFacts,
): DecisionInput {
  return {
    kind: request.kind,
    checklist: request.checklist,
    reasonCodes: request.reasonCodes,
    note: request.note,
    actor: facts.actor,
    from: facts.from,
    preparedBy: facts.preparedBy,
    preparedByPersonId: facts.preparedByPersonId,
    separation:
      facts.submissionProvider === undefined || facts.submissionProvider === 'sandbox'
        ? separationMode()
        : 'enforced',
    env: adminEnv(),
  };
}
