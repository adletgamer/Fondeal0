import { KybStatus, PassportStatus } from '@fondealo/types';
import type { DataSource } from './data/opportunities';

type PassportSource = Exclude<DataSource, 'unavailable'>;

/** A record's location never proves that the underlying business was reviewed. */
export function passportTrustCopy(source: PassportSource, kyb: KybStatus, status: PassportStatus) {
  if (source === 'demo') {
    return {
      sourceLabel: 'Sample',
      statusLabel: 'Sample · not verified',
      recordLabel: 'Synthetic example',
      detail:
        'Illustrative identity, score and activity. No KYB review or on-chain Passport is evidenced.',
    };
  }

  const statusLabel =
    status === PassportStatus.Revoked
      ? 'Passport revoked'
      : status === PassportStatus.Frozen
        ? 'Passport frozen'
        : kyb === KybStatus.Accepted
          ? 'KYB acceptance recorded'
          : kyb === KybStatus.Processing
            ? 'KYB pending'
            : kyb === KybStatus.Rejected
              ? 'KYB rejected'
              : 'KYB not verified';

  return source === 'chain'
    ? {
        sourceLabel: 'Stellar Testnet',
        statusLabel,
        recordLabel: 'Passport record on Testnet',
        detail: 'An on-chain record alone does not prove an independent KYB review.',
      }
    : {
        sourceLabel: 'Stored record',
        statusLabel,
        recordLabel: 'Database Passport record',
        detail: 'This is stored data; live chain verification is not shown.',
      };
}
