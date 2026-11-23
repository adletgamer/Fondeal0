import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import type { NormalizedCheck } from './kyb-server';

/**
 * Didit KYC for a business's legal representative (DNI/CE, liveness, face
 * match; AML screening if the workflow includes it). Docs:
 * https://docs.didit.me/sessions-api/create-session and
 * https://docs.didit.me/integration/webhooks (checked 2026-11-09).
 *
 * Fail-closed: no configuration, a timeout, an error or a malformed reply
 * never approves anything. A Didit "Approved" is evidence for a reviewer
 * (ADR-0010); only a human decision in the Admin changes the KYB case.
 */

export const DIDIT_PROVIDER_ID = 'didit';
const API_BASE = 'https://verification.didit.me';
/** Didit's own replay window for `X-Timestamp`. */
const MAX_SKEW_SECONDS = 300;

export interface DiditConfig {
  apiKey: string;
  workflowId: string;
  webhookSecret: string;
  /** Which Didit application this deployment talks to. Live events are refused on sandbox and vice versa. */
  environment: 'sandbox' | 'live';
  /** Where Didit sends the user back, e.g. https://www.fondealo.xyz/business/verify. */
  callbackUrl?: string;
}

/** Null unless every value is set: an unconfigured provider is unavailable, not permissive. */
export function diditConfig(env: NodeJS.ProcessEnv = process.env): DiditConfig | null {
  const apiKey = env.DIDIT_API_KEY;
  const workflowId = env.DIDIT_KYC_WORKFLOW_ID;
  const webhookSecret = env.DIDIT_WEBHOOK_SECRET;
  if (!apiKey || !workflowId || !webhookSecret) return null;
  return {
    apiKey,
    workflowId,
    webhookSecret,
    environment: env.DIDIT_ENVIRONMENT === 'live' ? 'live' : 'sandbox',
    callbackUrl: env.DIDIT_CALLBACK_URL?.startsWith('https://')
      ? env.DIDIT_CALLBACK_URL
      : undefined,
  };
}

/* ------------------------------ session creation ------------------------------ */

const sessionSchema = z.object({
  session_id: z.string().uuid(),
  url: z.string().url(),
  status: z.string(),
});

export type SessionResult =
  | { ok: true; sessionId: string; url: string }
  | {
      ok: false;
      code: 'NOT_CONFIGURED' | 'PROVIDER_TIMEOUT' | 'PROVIDER_ERROR' | 'MALFORMED_RESPONSE';
      retryable: boolean;
    };

/**
 * Starts a hosted verification. `vendorData` must be an opaque id (the KYB
 * submission id), never a name, DNI or RUC: Didit echoes it in webhooks.
 */
export async function createDiditSession(
  input: { vendorData: string; callback?: string },
  config: DiditConfig | null,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 8000,
): Promise<SessionResult> {
  if (!config) return { ok: false, code: 'NOT_CONFIGURED', retryable: false };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`${API_BASE}/v3/session/`, {
      method: 'POST',
      headers: { 'x-api-key': config.apiKey, 'content-type': 'application/json' },
      body: JSON.stringify({
        workflow_id: config.workflowId,
        vendor_data: input.vendorData,
        // Without a callback Didit uses the workflow's default redirect.
        ...(input.callback ? { callback: input.callback } : {}),
        language: 'es',
      }),
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!res.ok) {
      // 429 and 5xx can be retried later; 4xx is a configuration problem.
      return {
        ok: false,
        code: 'PROVIDER_ERROR',
        retryable: res.status === 429 || res.status >= 500,
      };
    }
    const parsed = sessionSchema.safeParse(await res.json().catch(() => null));
    if (!parsed.success || !parsed.data.url.startsWith('https://')) {
      return { ok: false, code: 'MALFORMED_RESPONSE', retryable: false };
    }
    return { ok: true, sessionId: parsed.data.session_id, url: parsed.data.url };
  } catch (error) {
    const aborted = (error as { name?: string } | null)?.name === 'AbortError';
    return { ok: false, code: aborted ? 'PROVIDER_TIMEOUT' : 'PROVIDER_ERROR', retryable: true };
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------ webhook signature ------------------------------ */

/** Didit's V2 canonical form: recursively sorted keys, compact, Unicode kept as is. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.keys(value as Record<string, unknown>)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalJson((value as Record<string, unknown>)[k])}`);
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value);
}

function hmacHex(secret: string, data: string): string {
  return createHmac('sha256', secret).update(data, 'utf8').digest('hex');
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a, 'utf8');
  const y = Buffer.from(b, 'utf8');
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Accepts `X-Signature-V2` (canonical JSON) or `X-Signature` (raw bytes), or
 * their `-Previous` variants during a secret rotation, inside a 5-minute
 * window. The deprecated `X-Signature-Simple` does not cover the decision and
 * is never accepted.
 */
export function verifyDiditSignature(
  rawBody: string,
  headers: Headers,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  const ts = Number(headers.get('x-timestamp'));
  if (!Number.isFinite(ts) || Math.abs(nowSeconds - ts) > MAX_SKEW_SECONDS) return false;
  let canonical: string;
  try {
    canonical = canonicalJson(JSON.parse(rawBody));
  } catch {
    return false;
  }
  const candidates: [string, string][] = [
    ['x-signature-v2', hmacHex(secret, canonical)],
    ['x-signature', hmacHex(secret, rawBody)],
  ];
  return candidates.some(([name, expected]) =>
    [name, `${name}-previous`].some((h) => {
      const sig = headers.get(h);
      return Boolean(sig) && safeEqual(sig!.toLowerCase(), expected);
    }),
  );
}

/* ------------------------------ event normalization ------------------------------ */

const eventSchema = z.object({
  event_id: z.string().min(1).max(100),
  webhook_type: z.string(),
  session_id: z.string().min(1).max(100),
  status: z.string(),
  vendor_data: z.string().max(100).nullish(),
  environment: z.enum(['sandbox', 'live']).nullish(),
  created_at: z.number().nullish(),
});

export type DiditEvent =
  | { kind: 'ignore'; reason: string }
  | {
      kind: 'check';
      eventId: string;
      sessionId: string;
      submissionId: string;
      check: NormalizedCheck;
    };

/** Terminal statuses become a check; everything else is progress and is not stored. */
const TERMINAL: Record<string, { result: NormalizedCheck['result']; code: string }> = {
  Approved: { result: 'ProviderPass', code: 'DIDIT_APPROVED' },
  Declined: { result: 'ProviderFail', code: 'DIDIT_DECLINED' },
  'In Review': { result: 'NeedsReview', code: 'DIDIT_IN_REVIEW' },
  Abandoned: { result: 'Unavailable', code: 'DIDIT_ABANDONED' },
  Expired: { result: 'Unavailable', code: 'DIDIT_EXPIRED' },
  'Kyc Expired': { result: 'Unavailable', code: 'DIDIT_KYC_EXPIRED' },
};

/**
 * Turns a verified webhook body into a normalized check. Only the status is
 * kept: names, document numbers and images in `decision` are never stored by
 * Fondealo (they stay with Didit, retrievable by session id under the DPA).
 */
export function normalizeDiditEvent(body: unknown, config: DiditConfig): DiditEvent {
  const parsed = eventSchema.safeParse(body);
  if (!parsed.success) return { kind: 'ignore', reason: 'MALFORMED_EVENT' };
  const e = parsed.data;
  if (e.environment && e.environment !== config.environment) {
    return { kind: 'ignore', reason: 'ENVIRONMENT_MISMATCH' };
  }
  const terminal = TERMINAL[e.status];
  if (!terminal) return { kind: 'ignore', reason: 'NON_TERMINAL_STATUS' };
  if (!e.vendor_data) return { kind: 'ignore', reason: 'NO_VENDOR_DATA' };
  const checkedAt = e.created_at ? new Date(e.created_at * 1000) : new Date();
  return {
    kind: 'check',
    eventId: e.event_id,
    sessionId: e.session_id,
    submissionId: e.vendor_data,
    check: {
      providerId: DIDIT_PROVIDER_ID,
      sourceType: 'third-party',
      checkType: 'representative-identity',
      result: terminal.result,
      checkedAt,
      expiresAt: null,
      reasonCodes: [terminal.code, `DIDIT_ENV_${config.environment.toUpperCase()}`],
      failureCode: terminal.result === 'Unavailable' ? terminal.code : null,
      retryable: terminal.result === 'Unavailable',
    },
  };
}
