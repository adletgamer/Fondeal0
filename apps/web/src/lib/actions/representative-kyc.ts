'use server';

import { prisma } from '@fondealo/database';
import { getSession } from '@/lib/auth/session';
import { createDiditSession, diditConfig, DIDIT_PROVIDER_ID } from '@/lib/providers/didit';

export type StartKycResult = { ok: true; url: string } | { ok: false; error: string };

const UNAVAILABLE = 'La verificación de identidad no está disponible en este momento.';

/**
 * Starts the legal representative's identity check (Didit hosted flow) for
 * the business's open KYB application. Identity and ownership come from the
 * verified session. The result arrives by webhook as evidence; it never
 * approves the application by itself.
 */
export async function startRepresentativeKyc(): Promise<StartKycResult> {
  const session = await getSession();
  if (!session?.stellarAddress) {
    return { ok: false, error: 'Tu sesión expiró. Recarga la página e inicia sesión de nuevo.' };
  }
  if (session.role !== 'Business') {
    return { ok: false, error: 'Solo las cuentas de empresa pueden verificar a su representante.' };
  }
  const config = diditConfig();
  if (!config) return { ok: false, error: UNAVAILABLE };

  let submission: { id: string; businessId: string } | null;
  try {
    submission = await prisma.kybSubmission.findFirst({
      where: { business: { stellarAddress: session.stellarAddress }, status: 'Processing' },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { id: true, businessId: true },
    });
  } catch {
    return { ok: false, error: UNAVAILABLE };
  }
  if (!submission) {
    return { ok: false, error: 'Primero envía los datos de tu empresa para revisión.' };
  }

  // The submission id is opaque: no name, DNI or RUC travels to Didit as vendor_data.
  const started = await createDiditSession(
    { vendorData: submission.id, callback: config.callbackUrl },
    config,
  );
  const audit = (action: string, metadata: Record<string, string | boolean>) =>
    prisma.verificationAuditEvent.create({
      data: {
        businessId: submission!.businessId,
        kybSubmissionId: submission!.id,
        actorPrivyUserId: session.privyUserId,
        action,
        metadata: { provider: DIDIT_PROVIDER_ID, ...metadata },
      },
    });

  if (!started.ok) {
    await audit('ProviderSessionFailed', {
      code: started.code,
      retryable: started.retryable,
    }).catch(() => undefined);
    return {
      ok: false,
      error: started.retryable
        ? 'El servicio de verificación no respondió. Inténtalo de nuevo en unos minutos.'
        : UNAVAILABLE,
    };
  }
  try {
    // The webhook only accepts results for sessions recorded here.
    await audit('ProviderSessionStarted', { sessionId: started.sessionId });
  } catch {
    return { ok: false, error: UNAVAILABLE };
  }
  return { ok: true, url: started.url };
}
