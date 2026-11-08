import type { WaitlistCountry, WaitlistEmailStatus, WaitlistProfile } from '@fondealo/database';

/** Short Admin labels. The public form keeps its own, longer wording. */
export const PROFILE_LABEL: Record<WaitlistProfile, string> = {
  StartupPreSeed: 'Startup pre-seed / seed',
  StartupRevenue: 'Startup con ingresos',
  Mype: 'MYPE',
  Funder: 'Financiador',
  Other: 'Otro',
};

export const COUNTRY_LABEL: Record<WaitlistCountry, string> = {
  Peru: 'Perú',
  UnitedStates: 'Estados Unidos',
  OtherCountry: 'Otro país',
  NotIncorporated: 'Sin constituir',
};

/** `Sent` is provider acceptance, not inbox delivery. */
export const EMAIL_STATUS_LABEL: Record<WaitlistEmailStatus | 'None', string> = {
  Pending: 'Pendiente',
  Sent: 'Aceptado por el proveedor',
  Failed: 'Fallido',
  Delivered: 'Entregado',
  Bounced: 'Rebotado',
  None: 'Sin correo (registro anterior)',
};
