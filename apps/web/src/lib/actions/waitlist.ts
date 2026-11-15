'use server';

import { createHmac } from 'node:crypto';
import { headers } from 'next/headers';
import { after } from 'next/server';
import { z } from 'zod';
import { prisma } from '@fondealo/database';
import { describeError } from '@/lib/auth/session';
import {
  WAITLIST_COUNTRIES,
  WAITLIST_HONEYPOT_FIELD,
  WAITLIST_MESSAGES,
  WAITLIST_PROFILES,
  firstName,
  normalizeFullName,
  waitlistConsentVersion,
  type WaitlistField,
  type WaitlistLocale,
  type WaitlistMessageKey,
} from '@/lib/waitlist';
import { deliverWelcomeEmail } from '@/lib/waitlist-email/deliver';
import {
  parseReadinessSubmission,
  scoreAssessment,
  type ReadinessResult,
  type ReadinessSubmission,
} from '@/lib/readiness/assessment';
import { cleanAttribution } from '@/lib/readiness/attribution';

/** `name` is the visitor's own first name, echoed back for the thank-you screen. */
export type WaitlistResult =
  | { ok: true; name: string }
  | { ok: false; error: string; fieldErrors?: Partial<Record<WaitlistField, string>> };

/** At most this many new entries per hashed IP inside the window. */
const RATE_LIMIT = 5;
const RATE_WINDOW_MS = 10 * 60 * 1000;

const waitlistSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(1, 'fullName.required')
    .max(400, 'fullName.invalid')
    .transform((value, ctx) => {
      const name = normalizeFullName(value);
      if (!name) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'fullName.invalid' });
        return z.NEVER;
      }
      return name;
    }),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, 'email.required')
    .max(254, 'email.long')
    .email('email.invalid'),
  profile: z.enum(WAITLIST_PROFILES, { message: 'profile' }),
  country: z.enum(WAITLIST_COUNTRIES, { message: 'country' }),
  companyName: z
    .string()
    .trim()
    .max(120, 'companyName.long')
    .optional()
    .transform((v) => (v ? v : undefined)),
  consent: z.literal('on', { message: 'consent' }),
});

/** Upper bound for the serialized answers; six short codes fit in far less. */
const READINESS_ANSWERS_MAX = 1000;

/**
 * The diagnostic part of a submission, when there is one. `undefined` means
 * the visitor did not come from the diagnostic; `null` means the payload was
 * present but invalid (tampered, stale version or incomplete).
 */
function readReadiness(
  formData: FormData,
): { submission: ReadinessSubmission; result: ReadinessResult } | null | undefined {
  const version = formData.get('readinessVersion');
  if (version === null || version === '') return undefined;
  const rawAnswers = String(formData.get('readinessAnswers') ?? '');
  if (rawAnswers.length > READINESS_ANSWERS_MAX) return null;
  let answers: unknown;
  try {
    answers = JSON.parse(rawAnswers);
  } catch {
    return null;
  }
  const submission = parseReadinessSubmission({
    version,
    segment: formData.get('readinessSegment'),
    stage: formData.get('readinessStage'),
    answers,
  });
  if (!submission) return null;
  // Never trust a band from the browser: recompute it from the answers.
  return { submission, result: scoreAssessment(submission.segment, submission.answers) };
}

/**
 * HMAC of the caller's IP with a server secret. A plain hash of an IPv4
 * address is reversible by brute force, so without a secret no IP-derived
 * value is stored at all (and rate limiting is skipped).
 */
async function clientIpHash(): Promise<string | null> {
  const secret = process.env.WAITLIST_IP_SECRET;
  if (!secret) return null;
  const h = await headers();
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip')?.trim();
  if (!ip) return null;
  return createHmac('sha256', secret).update(ip).digest('hex');
}

/**
 * Public action behind the landing's early-access form and the Business
 * Readiness Check. Creates a WaitlistEntry and nothing else — no account,
 * wallet, Business, KYB or Passport record. Diagnostic answers are stored
 * only here, with consent, after the server recomputes their result.
 *
 * Privacy: an address that is already on the list gets the same success
 * answer and its row is left untouched, so the form can't be used to learn
 * who signed up or to change someone else's entry. A filled honeypot also
 * gets a success answer, without writing.
 */
export async function joinWaitlist(
  _prev: WaitlistResult | null,
  formData: FormData,
): Promise<WaitlistResult> {
  if (String(formData.get(WAITLIST_HONEYPOT_FIELD) ?? '').trim() !== '') {
    const name = normalizeFullName(String(formData.get('fullName') ?? ''));
    return { ok: true, name: firstName(name) ?? '' };
  }

  const locale: WaitlistLocale = formData.get('locale') === 'en' ? 'en' : 'es';
  const t = WAITLIST_MESSAGES[locale];

  const parsed = waitlistSchema.safeParse({
    fullName: formData.get('fullName') ?? '',
    email: formData.get('email') ?? '',
    profile: formData.get('profile') ?? undefined,
    country: formData.get('country') ?? undefined,
    companyName: formData.get('companyName') ?? undefined,
    consent: formData.get('consent') ?? undefined,
  });
  if (!parsed.success) {
    const fieldErrors: Partial<Record<WaitlistField, string>> = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as WaitlistField;
      fieldErrors[field] ??= t[issue.message as WaitlistMessageKey] ?? t.summary;
    }
    return { ok: false, error: t.summary, fieldErrors };
  }
  const d = parsed.data;
  const readiness = readReadiness(formData);
  if (readiness === null) {
    return { ok: false, error: t.summary, fieldErrors: { readiness: t.readiness } };
  }
  // Invalid campaign labels are dropped, never rejected: attribution is optional.
  const attribution = cleanAttribution({
    utmSource: formData.get('utmSource'),
    utmMedium: formData.get('utmMedium'),
    utmCampaign: formData.get('utmCampaign'),
    utmContent: formData.get('utmContent'),
    utmTerm: formData.get('utmTerm'),
    landingPath: formData.get('landingPath'),
  });
  const success: WaitlistResult = { ok: true, name: firstName(d.fullName) ?? d.fullName };

  try {
    const ipHash = await clientIpHash();
    if (ipHash) {
      const recent = await prisma.waitlistEntry.count({
        where: { ipHash, createdAt: { gte: new Date(Date.now() - RATE_WINDOW_MS) } },
      });
      if (recent >= RATE_LIMIT) {
        return { ok: false, error: t.rateLimited };
      }
    }

    const existing = await prisma.waitlistEntry.findUnique({
      where: { email: d.email },
      select: { id: true },
    });
    if (!existing) {
      // Entry and its welcome email in one write: the email is only ever
      // queued for a registration that was really saved, and never twice.
      const created = await prisma.waitlistEntry.create({
        data: {
          email: d.email,
          fullName: d.fullName,
          locale,
          profile: d.profile,
          country: d.country,
          companyName: d.companyName ?? null,
          // Interviews are no longer offered (consent v3); the column stays
          // for historical rows.
          interviewOptIn: false,
          consentVersion: waitlistConsentVersion(locale),
          consentAt: new Date(),
          ipHash,
          ...(readiness
            ? {
                readinessSegment: readiness.submission.segment,
                readinessStartupStage: readiness.submission.stage,
                readinessAnswers: readiness.submission.answers,
                readinessBand: readiness.result.band,
                readinessVersion: readiness.result.version,
              }
            : {}),
          // Only labels that survived validation; a plain landing visit stores none.
          ...Object.fromEntries(Object.entries(attribution).filter(([, v]) => v !== null)),
          welcomeEmail: { create: {} },
        },
        select: { welcomeEmail: { select: { id: true } } },
      });
      const emailId = created.welcomeEmail?.id;
      // After the response: a slow or failing provider never delays or fails
      // the registration. The cron retries anything left pending.
      if (emailId) {
        after(async () => {
          try {
            await deliverWelcomeEmail(emailId);
          } catch (error) {
            console.error('[joinWaitlist] welcome email deferred:', describeError(error));
          }
        });
      }
    }
    // Same answer for a new or an existing address (no enumeration, no resend).
    return success;
  } catch (err) {
    // Two identical submissions racing on the unique email: the address is on the list.
    if ((err as { code?: string }).code === 'P2002') return success;
    // Never log the address itself.
    console.error('[joinWaitlist] failed:', describeError(err));
    return { ok: false, error: t.unavailable };
  }
}
