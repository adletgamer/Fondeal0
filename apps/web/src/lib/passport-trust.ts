import { KybStatus, PassportStatus } from '@fondealo/types';
import type { DataSource } from './data/opportunities';

type PassportSource = Exclude<DataSource, 'unavailable'>;

/** A record's location never proves that the underlying business was reviewed. */
export function passportTrustCopy(source: PassportSource, kyb: KybStatus, status: PassportStatus) {
  if (source === 'demo') {
    return {
      sourceLabel: 'Ejemplo',
      statusLabel: 'Ejemplo · sin verificar',
      recordLabel: 'Ejemplo sintético',
      detail:
        'Identidad, puntaje y actividad ilustrativos. No hay revisión KYB ni Pasaporte on-chain que lo respalde.',
    };
  }

  const statusLabel =
    status === PassportStatus.Revoked
      ? 'Pasaporte revocado'
      : status === PassportStatus.Frozen
        ? 'Pasaporte congelado'
        : kyb === KybStatus.Accepted
          ? 'Aceptación KYB registrada'
          : kyb === KybStatus.Processing
            ? 'KYB pendiente'
            : kyb === KybStatus.Rejected
              ? 'KYB rechazado'
              : 'KYB sin verificar';

  return source === 'chain'
    ? {
        sourceLabel: 'Stellar Testnet',
        statusLabel,
        recordLabel: 'Registro del Pasaporte en Testnet',
        detail: 'Un registro on-chain por sí solo no prueba una revisión KYB independiente.',
      }
    : {
        sourceLabel: 'Registro guardado',
        statusLabel,
        recordLabel: 'Pasaporte en base de datos',
        detail: 'Son datos guardados; no se muestra una verificación en vivo en la cadena.',
      };
}
