'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@fondealo/database';
import { describeError, getSession } from '@/lib/auth/session';
import {
  PASSPORT_PATTERNS,
  PASSPORT_PRESET_IDS,
  isHexColor,
  parseTheme,
  type PassportPattern,
  type PassportPresetId,
  type PassportTheme,
} from '@/lib/passport-theme';

export type ThemeResult =
  { ok: true; message: string; theme: PassportTheme } | { ok: false; error: string };

/**
 * Saves how the caller's Passport looks. This is presentation only: it writes
 * three off-chain columns and can never touch score, risk band, KYB status or
 * any other credit field — those are rendered by the fixed trust layer.
 */
export async function savePassportTheme(
  _prev: ThemeResult | null,
  formData: FormData,
): Promise<ThemeResult> {
  const session = await getSession();
  if (!session?.stellarAddress) {
    return { ok: false, error: 'Tu sesión expiró. Recarga la página e inicia sesión de nuevo.' };
  }
  if (session.role !== 'Business') {
    return { ok: false, error: 'Solo las cuentas de empresa pueden personalizar un Pasaporte.' };
  }

  const preset = String(formData.get('preset') ?? '');
  const pattern = String(formData.get('pattern') ?? '');
  const accent = String(formData.get('accent') ?? '');

  if (!PASSPORT_PRESET_IDS.includes(preset as PassportPresetId)) {
    return { ok: false, error: 'Elige uno de los temas de color disponibles.' };
  }
  if (!PASSPORT_PATTERNS.includes(pattern as PassportPattern)) {
    return { ok: false, error: 'Elige uno de los patrones disponibles.' };
  }
  if (preset === 'custom' && !isHexColor(accent)) {
    return { ok: false, error: 'Ingresa un color válido, como #22d3ee.' };
  }

  const theme = parseTheme({ preset, accent, pattern });

  try {
    await prisma.business.update({
      where: { stellarAddress: session.stellarAddress },
      data: {
        passportTheme: theme.preset,
        passportAccent: theme.accent,
        passportPattern: theme.pattern,
      },
    });
  } catch (err) {
    if ((err as { code?: string }).code === 'P2025') {
      return {
        ok: false,
        error: 'Primero verifica tu empresa; luego podrás personalizar su Pasaporte.',
      };
    }
    console.error('[savePassportTheme] failed:', describeError(err));
    return { ok: false, error: 'No pudimos guardar el tema. Inténtalo de nuevo en un momento.' };
  }

  revalidatePath('/business', 'layout');
  revalidatePath('/invest', 'layout');
  return { ok: true, message: 'Apariencia del Pasaporte guardada.', theme };
}
