'use client';

import { useId, useMemo, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Button, cn } from '@fondealo/ui';
import { makerCheckerError, validateDecision } from '@/lib/kyb/decision';
import { submitKybDecision } from '@/lib/kyb/decision-actions';
import { actionFor, can } from '@/lib/kyb/authz';
import { POLICY_ITEMS, POLICY_VERSION, SOURCE_LABEL, acceptedSources } from '@/lib/kyb/policy';
import { reasonCode, reasonsFor } from '@/lib/kyb/reason-codes';
import { STATUS_LABEL, allowedKinds } from '@/lib/kyb/states';
import type {
  AdminEnv,
  CaseStatus,
  ChecklistAnswer,
  DecisionKind,
  EvidenceSource,
  Actor,
  SeparationMode,
} from '@/lib/kyb/types';

const ACTION_LABEL: Record<DecisionKind, string> = {
  Claim: 'Tomar el caso',
  RequestInformation: 'Pedir información',
  Approve: 'Aprobar KYB',
  Reject: 'Rechazar',
  Reopen: 'Reabrir',
};

const field =
  'w-full rounded-lg border border-line-strong bg-surface-0 px-3 py-2.5 text-sm text-ink placeholder:text-ink-faint';

type Stage = 'edit' | 'confirm' | 'done';

const blank = (): Record<string, ChecklistAnswer> =>
  Object.fromEntries(
    POLICY_ITEMS.map((i) => [
      i.id,
      { itemId: i.id, outcome: 'NotChecked', source: null, note: '' },
    ]),
  );

/**
 * Where a reviewer records a decision. It runs the same `validateDecision` the
 * server runs, so the screen explains exactly what is missing, and it only
 * promises what the back-office really does today (`capabilities`). When
 * decisions are persisted, the server re-reads the case and has the last word.
 */
export function DecisionPanel({
  caseId,
  legalName,
  status,
  actor,
  preparedBy,
  preparedByPersonId,
  separation,
  env,
  capabilities,
}: {
  caseId: string;
  legalName: string;
  status: CaseStatus;
  actor: Actor;
  preparedBy: string | null;
  preparedByPersonId: string | null;
  separation: SeparationMode;
  env: AdminEnv;
  capabilities: { persistsDecisions: boolean; queuesPassportIssuance: boolean };
}) {
  const [kind, setKind] = useState<DecisionKind | null>(null);
  const [answers, setAnswers] = useState(blank);
  const [reasons, setReasons] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [stage, setStage] = useState<Stage>('edit');
  const [attempted, setAttempted] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const uid = useId();
  const router = useRouter();
  const [saving, startSaving] = useTransition();
  const [serverErrors, setServerErrors] = useState<string[]>([]);
  // The refreshed case changes `status`, so the saved outcome is kept on its own.
  const [savedTo, setSavedTo] = useState<CaseStatus | null>(null);
  // One key per confirmation, so a double click or a retry records one decision.
  const attemptKey = useRef<string | null>(null);
  const persists = capabilities.persistsDecisions;

  const kinds = allowedKinds(status).filter((kind) => can(actor, actionFor(kind)));
  // Explain a maker-checker block before the reviewer fills in the checklist.
  const decides = kinds.includes('Approve') || kinds.includes('Reject');
  const blockedReason = decides
    ? makerCheckerError({ kind: 'Approve', actor, preparedBy, preparedByPersonId, separation })
    : null;
  const samePreparer =
    preparedBy !== null &&
    (preparedBy === actor.id || (actor.personId != null && actor.personId === preparedByPersonId));
  const sources = acceptedSources(env);

  const check = useMemo(
    () =>
      kind
        ? validateDecision({
            kind,
            from: status,
            actor,
            preparedBy,
            preparedByPersonId,
            separation,
            checklist: Object.values(answers),
            reasonCodes: reasons,
            note,
            env,
          })
        : null,
    [kind, status, actor, preparedBy, preparedByPersonId, separation, answers, reasons, note, env],
  );

  function go(next: Stage) {
    if (next === 'confirm') attemptKey.current = crypto.randomUUID();
    setServerErrors([]);
    setStage(next);
    // Move focus to the new step so a screen reader announces it.
    queueMicrotask(() => heading.current?.focus());
  }

  function confirm() {
    if (!kind || !check?.ok) return;
    if (!persists) {
      go('done');
      return;
    }
    const request = { kind, checklist: Object.values(answers), reasonCodes: reasons, note };
    startSaving(async () => {
      try {
        const result = await submitKybDecision(caseId, request, attemptKey.current);
        if (result.ok) {
          setSavedTo(result.toStatus);
          go('done');
          router.refresh();
        } else {
          setServerErrors(result.errors);
        }
      } catch {
        setServerErrors(['No pudimos guardar la decisión. Inténtalo de nuevo en un momento.']);
      }
    });
  }

  function reset() {
    setSavedTo(null);
    setKind(null);
    setAnswers(blank());
    setReasons([]);
    setNote('');
    setAttempted(false);
    go('edit');
  }

  function patch(id: string, p: Partial<ChecklistAnswer>) {
    setAnswers((a) => ({ ...a, [id]: { ...a[id]!, ...p } }));
  }

  const chooseKind = (k: DecisionKind) => {
    setKind(k);
    setReasons([]);
    setAttempted(false);
  };

  return (
    <section
      id="decision"
      aria-labelledby={`${uid}-title`}
      className="scroll-mt-6 rounded-2xl border border-line bg-surface-200 p-5 sm:p-6"
    >
      <h2
        id={`${uid}-title`}
        ref={heading}
        tabIndex={-1}
        className="text-base font-semibold focus:outline-none"
      >
        {stage === 'edit'
          ? 'Decisión'
          : stage === 'confirm'
            ? 'Confirma la decisión'
            : persists
              ? 'Decisión guardada'
              : 'Decisión simulada'}
      </h2>
      <p className="mt-1 text-[13px] text-ink-muted">
        Estado actual: {STATUS_LABEL[status]} · Política {POLICY_VERSION}
      </p>
      {!persists ? (
        <p className="mt-3 rounded-lg border border-info-text/20 bg-info-soft px-3 py-2 text-xs text-info-text">
          Modo de práctica · las decisiones de esta vista no se guardan.
        </p>
      ) : (
        <p className="mt-3 rounded-lg border border-gold-text/20 bg-gold-soft px-3 py-2 text-xs text-gold-text">
          {env === 'production' ? 'Producción' : 'Base de prueba aislada'} · las decisiones se
          guardan y no se pueden editar ni borrar.
        </p>
      )}
      {blockedReason ? (
        <p role="note" className="mt-3 rounded-xl bg-gold-soft p-3 text-[13px] text-gold-text">
          No puedes aprobar ni rechazar este caso. {blockedReason}
        </p>
      ) : null}
      {separation === 'solo' && samePreparer ? (
        <p className="mt-3 rounded-xl bg-gold-soft p-3 text-[13px] text-gold-text">
          Modo de un solo operador (Testnet): preparaste este caso y también puedes decidirlo. En
          producción debe decidirlo otra persona.
        </p>
      ) : null}

      {stage === 'edit' ? (
        <div className="mt-5 space-y-6">
          <div role="radiogroup" aria-label="Acción" className="grid gap-2">
            {kinds.map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={kind === k}
                onClick={() => chooseKind(k)}
                className={cn(
                  'min-h-11 rounded-lg px-4 text-left text-sm font-medium transition-colors',
                  kind === k
                    ? 'bg-brand-fill text-on-brand'
                    : 'bg-surface-0/60 text-ink hover:bg-surface-0',
                )}
              >
                {ACTION_LABEL[k]}
              </button>
            ))}
          </div>

          {kind === 'Approve' ? (
            <div className="space-y-4">
              <p className="text-sm text-ink-muted">
                Confirma cada punto con una fuente que lo respalde. “Solo declarado” no cuenta.
              </p>
              {POLICY_ITEMS.map((item) => {
                const a = answers[item.id]!;
                const name = `${uid}-${item.id}`;
                return (
                  <fieldset key={item.id} className="rounded-xl bg-surface-0/50 p-4">
                    <legend className="px-1 text-sm font-medium">
                      {item.label}
                      {item.required ? null : (
                        <span className="font-normal text-ink-muted"> (opcional)</span>
                      )}
                    </legend>
                    <p className="text-[13px] text-ink-muted">{item.hint}</p>
                    <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
                      {(['Confirmed', 'NotConfirmed'] as const).map((o) => (
                        <label key={o} className="inline-flex min-h-11 items-center gap-2 text-sm">
                          <input
                            type="radio"
                            name={name}
                            checked={a.outcome === o}
                            onChange={() =>
                              patch(item.id, {
                                outcome: o,
                                source: o === 'Confirmed' ? a.source : null,
                              })
                            }
                            className="h-4 w-4 accent-[rgb(var(--brand-fill))]"
                          />
                          {o === 'Confirmed' ? 'Confirmado' : 'No confirmado'}
                        </label>
                      ))}
                    </div>
                    {a.outcome === 'Confirmed' ? (
                      <div className="mt-2 space-y-3">
                        <label className="block text-sm">
                          <span className="mb-1 block text-ink-muted">Fuente</span>
                          <select
                            className={field}
                            value={a.source ?? ''}
                            onChange={(e) =>
                              patch(item.id, {
                                source: (e.target.value || null) as EvidenceSource | null,
                              })
                            }
                          >
                            <option value="">Elige una fuente…</option>
                            {sources.map((s) => (
                              <option key={s} value={s}>
                                {SOURCE_LABEL[s]}
                              </option>
                            ))}
                            <option value="declared-only">{SOURCE_LABEL['declared-only']}</option>
                          </select>
                        </label>
                        {a.source === 'reviewer-attested' ? (
                          <label className="block text-sm">
                            <span className="mb-1 block text-ink-muted">
                              Qué revisaste, dónde y cuándo
                            </span>
                            <textarea
                              className={field}
                              rows={2}
                              value={a.note}
                              onChange={(e) => patch(item.id, { note: e.target.value })}
                              placeholder="Ej.: Consulté la ficha RUC en el portal tributario el 22/10; activo y habido."
                            />
                          </label>
                        ) : null}
                      </div>
                    ) : null}
                  </fieldset>
                );
              })}
            </div>
          ) : null}

          {kind === 'RequestInformation' || kind === 'Reject' ? (
            <fieldset className="space-y-1">
              <legend className="text-sm font-medium">Motivo</legend>
              {reasonsFor(kind).map((r) => (
                <label key={r.code} className="flex min-h-11 items-start gap-3 py-2 text-sm">
                  <input
                    type="checkbox"
                    checked={reasons.includes(r.code)}
                    onChange={(e) =>
                      setReasons((rs) =>
                        e.target.checked ? [...rs, r.code] : rs.filter((c) => c !== r.code),
                      )
                    }
                    className="mt-0.5 h-4 w-4 accent-[rgb(var(--brand-fill))]"
                  />
                  <span>{r.internal}</span>
                </label>
              ))}
            </fieldset>
          ) : null}

          {kind === 'RequestInformation' || kind === 'Reject' || kind === 'Reopen' ? (
            <label className="block text-sm">
              <span className="mb-1 block text-ink-muted">
                {kind === 'Reopen' ? 'Por qué se reabre' : 'Nota interna'}
              </span>
              <textarea
                className={field}
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
          ) : null}

          {attempted && check && !check.ok ? (
            <div role="alert" className="rounded-xl bg-danger-soft p-4 text-sm text-danger-text">
              <p className="font-medium">Antes de continuar:</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {check.errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {kind ? (
            <Button
              type="button"
              className="w-full"
              onClick={() => {
                setAttempted(true);
                if (check?.ok) go('confirm');
              }}
            >
              Revisar y confirmar
            </Button>
          ) : null}
        </div>
      ) : null}

      {stage === 'confirm' && kind && check?.ok ? (
        <div className="mt-5 space-y-5 text-sm">
          <p>
            Vas a <strong>{ACTION_LABEL[kind].toLowerCase()}</strong> a {legalName}. El caso pasará
            a <strong>{STATUS_LABEL[check.to]}</strong>.
          </p>

          {kind === 'Approve' ? (
            <ul className="space-y-1.5 rounded-xl bg-surface-0/50 p-4">
              {POLICY_ITEMS.filter((i) => answers[i.id]!.outcome === 'Confirmed').map((i) => (
                <li key={i.id}>
                  {i.label} ·{' '}
                  <span className="text-ink-muted">{SOURCE_LABEL[answers[i.id]!.source!]}</span>
                </li>
              ))}
            </ul>
          ) : null}

          {check.reasonCodes.length > 0 ? (
            <div className="rounded-xl bg-surface-0/50 p-4">
              <p className="text-[13px] text-ink-muted">Lo que verá la empresa</p>
              <ul className="mt-1 space-y-1">
                {check.reasonCodes.map((c) => (
                  <li key={c}>{reasonCode(c)?.userMessage}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {kind === 'Approve' ? (
            <p className="text-ink-muted">
              Esto confirma la identidad de la empresa. <strong>No aprueba financiamiento</strong>:
              el riesgo se decide aparte.
            </p>
          ) : null}

          {!persists ? (
            <p className="rounded-xl bg-info-soft p-4 text-info-text">
              Vista previa: no se guarda la decisión
              {kind === 'Approve' && !capabilities.queuesPassportIssuance
                ? ' y no se emite ningún Pasaporte'
                : ''}
              .
            </p>
          ) : (
            <p className="rounded-xl bg-surface-0/50 p-4 text-ink-muted">
              La decisión quedará registrada a tu nombre y no se puede deshacer; para cambiarla
              habrá que reabrir el caso.{' '}
              {kind === 'RequestInformation' || kind === 'Reject'
                ? 'La empresa verá el nuevo estado y los motivos elegidos; tu nota interna no.'
                : 'La empresa verá el nuevo estado en su panel.'}
              {kind === 'Approve' && !capabilities.queuesPassportIssuance
                ? ' Todavía no se emite el Pasaporte.'
                : ''}
            </p>
          )}

          {serverErrors.length ? (
            <div role="alert" className="rounded-xl bg-danger-soft p-4 text-sm text-danger-text">
              <p className="font-medium">No se guardó la decisión:</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {serverErrors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="grid gap-2 sm:grid-cols-2">
            <Button type="button" variant="outline" disabled={saving} onClick={() => go('edit')}>
              Volver
            </Button>
            <Button type="button" disabled={saving} aria-busy={saving} onClick={confirm}>
              {saving ? 'Guardando…' : 'Confirmar'}
            </Button>
          </div>
        </div>
      ) : null}

      {stage === 'done' && (savedTo || (kind && check?.ok)) ? (
        <div className="mt-5 space-y-4 text-sm" role="status">
          {persists ? (
            <p>
              Decisión registrada: {legalName} quedó en{' '}
              <strong>{STATUS_LABEL[savedTo ?? status]}</strong>.
            </p>
          ) : (
            <p>
              Simulación completa: {legalName} quedaría en{' '}
              <strong>{check?.ok ? STATUS_LABEL[check.to] : ''}</strong>. No se guardó nada.
            </p>
          )}
          <Button type="button" variant="outline" onClick={reset}>
            {persists ? 'Volver al caso' : 'Probar otra decisión'}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
