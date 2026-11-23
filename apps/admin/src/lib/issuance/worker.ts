import { prisma, type PassportIssuance } from '@fondealo/database';
import { transactionHashHex } from '@fondealo/sdk/stellar-tx';
import { PassportSimulationRejectedError } from '@fondealo/sdk/passport';
import type { PassportChain } from './chain';
import { currentEligibility, defer, transition } from './outbox';
import { attachVerifiedIssuerSignature, type IssuerSigningService } from './signing';

export interface WorkerDependencies {
  chain: PassportChain;
  signer: IssuerSigningService;
}

/** One leased state transition. Schedule repeatedly; a crash leaves a recoverable row. */
export async function processIssuance(
  row: PassportIssuance,
  deps: WorkerDependencies,
): Promise<void> {
  const { chain, signer } = deps;
  const business = await prisma.business.findUnique({ where: { id: row.businessId } });
  if (!business) return transition(row, 'ManualReview', 'BUSINESS_MISSING');
  if (row.contractId && row.contractId !== chain.config.contractId)
    return transition(row, 'ManualReview', 'CONTRACT_CHANGED');
  if (row.networkPassphrase && row.networkPassphrase !== chain.config.networkPassphrase)
    return transition(row, 'ManualReview', 'NETWORK_CHANGED');
  const check = await currentEligibility(prisma, row);

  if (row.status === 'Pending') {
    return transition(
      row,
      check.ok ? 'Approved' : 'ManualReview',
      check.ok ? 'ELIGIBILITY_CONFIRMED' : check.code,
    );
  }
  if (row.status === 'Approved') {
    if (!check.ok) return transition(row, 'ManualReview', check.code);
    await chain.assertIssuer();
    if (await chain.passport.exists(business.stellarAddress)) {
      const existing = await chain.verifiedState(
        business.stellarAddress,
        check.submissionHash,
        check.credentialHash,
        check.expiresAt,
      );
      return transition(
        row,
        existing ? 'Confirmed' : 'ManualReview',
        existing ? 'ONCHAIN_STATE_RECOVERED' : 'EXISTING_PASSPORT_CONFLICT',
        existing
          ? {
              contractId: chain.config.contractId,
              networkPassphrase: chain.config.networkPassphrase,
            }
          : {},
      );
    }
    return transition(row, 'ReadyToSign', 'ISSUER_ROLE_VERIFIED', {
      contractId: chain.config.contractId,
      networkPassphrase: chain.config.networkPassphrase,
    });
  }
  if (row.status === 'ReadyToSign') {
    if (!check.ok) return transition(row, 'ManualReview', check.code);
    await chain.assertIssuer();
    if (await chain.passport.exists(business.stellarAddress)) {
      const existing = await chain.verifiedState(
        business.stellarAddress,
        check.submissionHash,
        check.credentialHash,
        check.expiresAt,
      );
      return transition(
        row,
        existing ? 'Confirmed' : 'ManualReview',
        existing ? 'ONCHAIN_STATE_RECOVERED' : 'EXISTING_PASSPORT_CONFLICT',
      );
    }
    let unsignedXdr: string;
    try {
      unsignedXdr = await chain.passport.prepareIssue({
        issuer: chain.config.issuerAddress,
        business: business.stellarAddress,
        submissionHash: check.submissionHash,
        credentialHash: check.credentialHash,
        credentialExpiresAt: check.expiresAt,
        initialScore: 500,
      });
    } catch (error) {
      if (error instanceof PassportSimulationRejectedError)
        return transition(row, 'Failed', 'SIMULATION_REJECTED');
      throw error;
    }
    const hash = transactionHashHex(unsignedXdr, chain.config.networkPassphrase);
    const signature = await signer.signHash(
      hash,
      chain.config.issuerAddress,
      chain.config.networkPassphrase,
    );
    const signed = attachVerifiedIssuerSignature(
      unsignedXdr,
      signature,
      chain.config.issuerAddress,
      chain.config.networkPassphrase,
    );
    const rechecked = await currentEligibility(prisma, row);
    if (
      !rechecked.ok ||
      rechecked.submissionHash !== check.submissionHash ||
      rechecked.credentialHash !== check.credentialHash
    )
      return transition(row, 'ManualReview', 'APPROVAL_CHANGED_DURING_SIGNING');
    // Persist the signed envelope and hash before any network submission.
    await transition(row, 'Submitted', 'SIGNED_TRANSACTION_PERSISTED', {
      transactionHash: signed.hash,
      signedXdr: signed.signedXdr,
      nextAttemptAt: new Date(),
    });
    try {
      await chain.submit(signed.signedXdr, signed.hash);
    } catch {
      /* Next tick checks the hash and retries the same envelope. */
    }
    return;
  }
  if (row.status === 'Retrying') {
    if (row.retryCount >= 8) return transition(row, 'ManualReview', 'RETRY_LIMIT');
    if (!check.ok) return transition(row, 'ManualReview', check.code);
    return transition(row, row.signedXdr ? 'Submitted' : 'ReadyToSign', 'RETRY_SCHEDULED');
  }
  if (row.status === 'Submitted') {
    if (!row.transactionHash || !row.signedXdr)
      return transition(row, 'ManualReview', 'TRANSACTION_IDENTITY_MISSING');
    const status = await chain.transactionStatus(row.transactionHash);
    if (status === 'SUCCESS') return transition(row, 'Confirmed', 'SOROBAN_CONFIRMED');
    if (status === 'FAILED') {
      if (
        check.ok &&
        (await chain.verifiedState(
          business.stellarAddress,
          check.submissionHash,
          check.credentialHash,
          check.expiresAt,
        ))
      )
        return transition(row, 'Confirmed', 'ONCHAIN_STATE_RECOVERED');
      return transition(row, 'ManualReview', 'SOROBAN_TRANSACTION_FAILED');
    }
    if (
      check.ok &&
      (await chain.verifiedState(
        business.stellarAddress,
        check.submissionHash,
        check.credentialHash,
        check.expiresAt,
      ))
    )
      return transition(row, 'Confirmed', 'ONCHAIN_STATE_RECOVERED');
    if (!check.ok) return transition(row, 'ManualReview', check.code);
    try {
      await chain.submit(row.signedXdr, row.transactionHash);
    } catch {
      /* Unknown outcome; never sign a second envelope here. */
    }
    return defer(
      row,
      'RPC_NOT_YET_CONFIRMED',
      Math.min(300, 10 * 2 ** Math.min(row.retryCount, 5)),
    );
  }
  if (row.status === 'Confirmed') {
    if (!check.ok) return transition(row, 'ManualReview', check.code);
    const passport = await chain.verifiedState(
      business.stellarAddress,
      check.submissionHash,
      check.credentialHash,
      check.expiresAt,
    );
    if (!passport) return defer(row, 'CHAIN_READ_NOT_RECONCILED');
    await prisma.$transaction(async (tx) => {
      const updated = await tx.passportIssuance.updateMany({
        where: {
          id: row.id,
          status: 'Confirmed',
          leaseOwner: row.leaseOwner,
          leaseUntil: { gt: new Date() },
        },
        data: { status: 'Reconciled', leaseOwner: null, leaseUntil: null, lastErrorCode: null },
      });
      if (updated.count !== 1) throw new Error('Issuance lease or state changed');
      await tx.passportProjection.upsert({
        where: { businessId: row.businessId },
        create: {
          businessId: row.businessId,
          kybStatus: 'Accepted',
          score: passport.score,
          riskBand: passport.riskBand,
          loansTotal: passport.loansTotal,
          loansRepaid: passport.loansRepaid,
          onTimeStreak: passport.onTimeStreak,
          issuedAt: new Date(passport.issuedAt * 1000),
          updatedAt: new Date(passport.updatedAt * 1000),
          dataHash: check.submissionHash,
        },
        update: {
          kybStatus: 'Accepted',
          score: passport.score,
          riskBand: passport.riskBand,
          loansTotal: passport.loansTotal,
          loansRepaid: passport.loansRepaid,
          onTimeStreak: passport.onTimeStreak,
          issuedAt: new Date(passport.issuedAt * 1000),
          updatedAt: new Date(passport.updatedAt * 1000),
          dataHash: check.submissionHash,
        },
      });
      await tx.passportIssuanceEvent.create({
        data: {
          issuanceId: row.id,
          fromStatus: 'Confirmed',
          toStatus: 'Reconciled',
          reasonCode: 'CHAIN_STATE_VERIFIED',
          actor: 'issuance-worker',
          txHash: row.transactionHash,
        },
      });
    });
  }
}
