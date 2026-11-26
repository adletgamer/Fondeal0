import { randomUUID } from 'node:crypto';
import { Prisma } from '@fondealo/database';
import { deriveCase, sourceOf } from '../data';
import { MAKER_CHECKER_MESSAGES, validateDecision } from './decision';
import { serverDecisionInput, type ClientDecisionRequest } from './decision-server';
import { POLICY_ITEMS } from './policy';
import {
  buildDecisionRecord,
  credentialCommitment,
  newCommitmentSalt,
  type EvidenceSnapshot,
} from './record';
import { toKybStatus } from './states';
import type {
  ChecklistAnswer,
  ChecklistOutcome,
  DecisionKind,
  EvidenceSource,
  CaseStatus,
} from './types';

/**
 * Records one KYB decision (docs/adr/0011). Server-only and the single writer
 * of `KybDecision`: identity, roles, the case state, the preparer and the
 * evidence snapshot are all read from the database inside the caller's
 * transaction; the request only says what the reviewer chose.
 *
 * PostgreSQL enforces the same rules a second time (maker-checker by human,
 * solo only on sandbox data, approval fields, append-only), so a bug here
 * cannot record what the database forbids.
 */

const KINDS: readonly DecisionKind[] = [
  'Claim',
  'RequestInformation',
  'Approve',
  'Reject',
  'Reopen',
];
const OUTCOMES: readonly ChecklistOutcome[] = ['Confirmed', 'NotConfirmed', 'NotChecked'];
const SOURCES: readonly EvidenceSource[] = [
  'official-registry',
  'third-party',
  'reviewer-attested',
  'declared-only',
  'synthetic',
];
const ITEM_IDS = new Set(POLICY_ITEMS.map((item) => item.id));
const MAX_NOTE = 1000;
const MAX_REASONS = 10;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const WRITER_MESSAGES = {
  invalid: 'La solicitud no es válida. Recarga la página y vuelve a intentarlo.',
  inactive: 'Tu acceso no está activo. Pide a un Owner que lo revise.',
  notFound: 'El caso ya no existe.',
  duplicate: 'Esta solicitud ya se usó para otra decisión. Recarga la página.',
  changed: 'El caso cambió mientras decidías. Recarga la página y vuelve a intentarlo.',
  soloSandbox: 'El modo de un solo operador solo vale para casos de prueba (sandbox).',
  unavailable: 'No pudimos guardar la decisión. Inténtalo de nuevo en un momento.',
  noGrants:
    'El Admin todavía no tiene permiso para guardar decisiones en esta base. Pide al Owner que aplique los permisos de decisiones (fondealo_admin_kyb_decisions.sql).',
} as const;

/** Strict shape check of what the browser sent. Anything unexpected is refused, not repaired. */
export function parseDecisionRequest(raw: unknown): ClientDecisionRequest | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (!KINDS.includes(r.kind as DecisionKind)) return null;
  if (typeof r.note !== 'string' || r.note.length > MAX_NOTE) return null;
  if (
    !Array.isArray(r.reasonCodes) ||
    r.reasonCodes.length > MAX_REASONS ||
    !r.reasonCodes.every((c) => typeof c === 'string' && c.length <= 64)
  )
    return null;
  if (!Array.isArray(r.checklist) || r.checklist.length > ITEM_IDS.size) return null;
  const seen = new Set<string>();
  const checklist: ChecklistAnswer[] = [];
  for (const item of r.checklist as unknown[]) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
    const a = item as Record<string, unknown>;
    if (typeof a.itemId !== 'string' || !ITEM_IDS.has(a.itemId) || seen.has(a.itemId)) return null;
    if (!OUTCOMES.includes(a.outcome as ChecklistOutcome)) return null;
    if (a.source !== null && !SOURCES.includes(a.source as EvidenceSource)) return null;
    if (typeof a.note !== 'string' || a.note.length > MAX_NOTE) return null;
    seen.add(a.itemId);
    checklist.push({
      itemId: a.itemId,
      outcome: a.outcome as ChecklistOutcome,
      source: (a.source as EvidenceSource | null) ?? null,
      note: a.note,
    });
  }
  return {
    kind: r.kind as DecisionKind,
    checklist,
    reasonCodes: [...(r.reasonCodes as string[])],
    note: r.note,
  };
}

export function isIdempotencyKey(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}

export type WriteResult =
  | { ok: true; decisionId: string; toStatus: CaseStatus; replayed: boolean }
  | { ok: false; errors: string[] };

type WriterDb = Pick<
  Prisma.TransactionClient,
  '$queryRaw' | 'staffMember' | 'kybSubmission' | 'kybDecision' | 'staffAuditEvent'
>;

/**
 * Whether the connected role can make every write a decision needs. Read from
 * PostgreSQL itself, so a production role without the approved grants fails
 * before anything is written, with a message that says why.
 */
export async function decisionGrantsMissing(tx: Pick<WriterDb, '$queryRaw'>): Promise<boolean> {
  const rows = await tx.$queryRaw<Array<{ ok: boolean }>>(Prisma.sql`
    SELECT has_table_privilege(current_user, '"KybDecision"', 'INSERT')
       AND has_table_privilege(current_user, '"StaffAuditEvent"', 'INSERT')
       AND has_column_privilege(current_user, '"KybSubmission"', 'status', 'UPDATE')
       AND has_column_privilege(current_user, '"KybSubmission"', 'reviewedAt', 'UPDATE')
       AND has_column_privilege(current_user, '"KybSubmission"', 'provider', 'UPDATE') AS ok`);
  return rows[0]?.ok !== true;
}

/** Who issued a human KYB decision, as recorded on the submission. */
export const HUMAN_REVIEW_PROVIDER = 'manual-review';

/**
 * What the submission row says once a decision is recorded. The web app and
 * the issuance pipeline read `KybSubmission`, so the projection is written in
 * the same transaction as the decision and can never disagree with it.
 *
 * - An approval under enforced separation is a real human verification: the
 *   submission is `Accepted`, reviewed now, and its provider becomes
 *   `manual-review`, which the web app treats as real.
 * - A single-operator approval only exists on synthetic `sandbox` data and
 *   keeps that provider, so the business still sees a simulation.
 * - Every open state is `Processing` with no review date.
 */
export function submissionProjection(
  toStatus: CaseStatus,
  separation: 'enforced' | 'solo',
  now: Date,
): { status: 'Processing' | 'Accepted' | 'Rejected'; reviewedAt: Date | null; provider?: string } {
  const status = toKybStatus(toStatus);
  if (status === 'Processing') return { status, reviewedAt: null };
  if (status === 'Accepted' && separation === 'enforced')
    return { status, reviewedAt: now, provider: HUMAN_REVIEW_PROVIDER };
  return { status, reviewedAt: now };
}

export async function recordKybDecision(args: {
  tx: WriterDb;
  staffId: string;
  submissionId: string;
  request: ClientDecisionRequest;
  idempotencyKey: string;
  now: Date;
}): Promise<WriteResult> {
  const { tx, staffId, submissionId, request, idempotencyKey, now } = args;
  if (await decisionGrantsMissing(tx)) return { ok: false, errors: [WRITER_MESSAGES.noGrants] };

  // Identity and roles come from the database, never from the session payload alone.
  const staff = await tx.staffMember.findUnique({
    where: { id: staffId },
    select: {
      id: true,
      personId: true,
      roles: true,
      status: true,
      person: { select: { status: true } },
    },
  });
  if (!staff || staff.status !== 'Active' || staff.person?.status !== 'Active' || !staff.personId)
    return { ok: false, errors: [WRITER_MESSAGES.inactive] };

  // A retried click returns the decision it already recorded instead of a second one.
  const previous = await tx.kybDecision.findUnique({
    where: { idempotencyKey },
    select: { id: true, kybSubmissionId: true, actorStaffId: true, toStatus: true },
  });
  if (previous) {
    if (previous.actorStaffId !== staff.id || previous.kybSubmissionId !== submissionId)
      return { ok: false, errors: [WRITER_MESSAGES.duplicate] };
    return { ok: true, decisionId: previous.id, toStatus: previous.toStatus, replayed: true };
  }

  const row = await tx.kybSubmission.findUnique({
    where: { id: submissionId },
    select: {
      id: true,
      businessId: true,
      provider: true,
      dataHash: true,
      evidenceReferences: {
        select: { kind: true, sourceType: true, status: true },
        orderBy: { createdAt: 'asc' },
      },
      providerChecks: {
        select: { providerId: true, checkType: true, result: true },
        orderBy: { checkedAt: 'asc' },
      },
      kybDecisions: {
        select: {
          kind: true,
          toStatus: true,
          expiresAt: true,
          preparedByStaffId: true,
          preparedBy: { select: { personId: true } },
          actorStaffId: true,
          actor: { select: { personId: true } },
        },
        orderBy: [{ decidedAt: 'desc' }, { id: 'desc' }],
        take: 200,
      },
    },
  });
  if (!row) return { ok: false, errors: [WRITER_MESSAGES.notFound] };

  const facts = deriveCase(row.kybDecisions, now);
  const input = serverDecisionInput(request, {
    actor: { id: staff.id, personId: staff.personId, roles: staff.roles, status: staff.status },
    from: facts.status,
    preparedBy: facts.preparedBy,
    preparedByPersonId: facts.preparedByPersonId,
    submissionProvider: row.provider,
  });
  const check = validateDecision(input);
  if (!check.ok) return { ok: false, errors: check.errors };

  // Whoever claims a case prepares it; later decisions keep that preparer, so
  // the approval is always checked against the person who prepared the case.
  const preparedBy = request.kind === 'Claim' ? staff.id : facts.preparedBy;
  const snapshot: EvidenceSnapshot = {
    caseId: row.id,
    submissionId: row.id,
    submissionDataHash: row.dataHash,
    evidence: row.evidenceReferences.map((e) => ({
      kind: e.kind,
      source: sourceOf(e.sourceType),
      state: e.status,
    })),
    checks: row.providerChecks.map((c) => ({
      provider: c.providerId,
      checkType: c.checkType,
      result: c.result,
    })),
    checklist: request.kind === 'Approve' ? request.checklist : [],
  };
  const record = buildDecisionRecord({
    id: randomUUID(),
    input: { ...input, preparedBy },
    check,
    snapshot,
    now,
  });
  const salt = record.kind === 'Approve' ? newCommitmentSalt() : null;

  await tx.kybDecision.create({
    data: {
      id: record.id,
      businessId: row.businessId,
      kybSubmissionId: row.id,
      kind: record.kind,
      fromStatus: record.fromStatus,
      toStatus: record.toStatus,
      actorStaffId: record.actorId,
      preparedByStaffId: record.preparedBy,
      separationMode: record.separation,
      policyVersion: record.policyVersion,
      reasonCodes: record.reasonCodes,
      checklist: record.checklist as unknown as Prisma.InputJsonValue,
      evidenceSnapshotHash: record.evidenceSnapshotHash,
      credentialCommitment: salt ? credentialCommitment(record, salt) : null,
      commitmentSalt: salt,
      idempotencyKey,
      decidedAt: new Date(record.decidedAt),
      expiresAt: record.expiresAt ? new Date(record.expiresAt) : null,
    },
  });
  await tx.kybSubmission.update({
    where: { id: row.id },
    data: submissionProjection(record.toStatus, record.separation, now),
  });
  await tx.staffAuditEvent.create({
    data: {
      actorStaffId: staff.id,
      action: 'kyb.decision.recorded',
      metadata: {
        submissionId: row.id,
        businessId: row.businessId,
        decisionId: record.id,
        kind: record.kind,
        fromStatus: record.fromStatus,
        toStatus: record.toStatus,
        separation: record.separation,
        // The internal note has no column of its own; it stays with the staff audit trail.
        note: request.kind === 'Approve' ? '' : request.note.trim(),
      },
    },
  });
  return { ok: true, decisionId: record.id, toStatus: record.toStatus, replayed: false };
}

/** Maps a database refusal to a message the reviewer can act on. Never forwards the raw error. */
export function writerErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';
  if (message.includes('admin_person_maker_checker')) return MAKER_CHECKER_MESSAGES.samePerson;
  if (message.includes('kyb_solo_requires_sandbox')) return WRITER_MESSAGES.soloSandbox;
  if (code === 'P2034' || code === 'P2002') return WRITER_MESSAGES.changed;
  return WRITER_MESSAGES.unavailable;
}
