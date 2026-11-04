# Stellar indexer and reputation recovery

## Configuration

Run the admin service with these **names** configured. Keep values in a secret manager; no key belongs in PostgreSQL or this document.

| Variable | Purpose |
| --- | --- |
| `INDEXER_RPC_URL` | HTTPS RPC endpoint with `getEvents` and contract reads |
| `INDEXER_NETWORK_PASSPHRASE` | Exact network passphrase; checked against RPC |
| `INDEXER_START_LEDGER` | First ledger of the selected deployment, no earlier than the provider's `oldestLedger` |
| `INDEXER_PASSPORT_CONTRACT_ID` / `INDEXER_SCORE_CONTRACT_ID` / `INDEXER_ESCROW_CONTRACT_ID` | One compatible deployment set |
| `INDEXER_CRON_TOKEN` | Bearer token for the ingestion endpoint |
| `INDEXER_REBUILD_TOKEN` | Separate bearer token for projection rebuild |
| `REPUTATION_KEEPER_ADDRESS` | Configured escrow keeper address |
| `REPUTATION_SIGNER_URL` / `REPUTATION_SIGNER_TOKEN` | HTTPS external signer for the keeper; never a private key in app or DB |

Use `POST /api/internal/stellar-indexer` every 30–60 seconds. The endpoint processes at most one 100-event page per contract per call, verifies the network and retention range, audits a rotating five-opportunity window against contract reads, and handles up to five reconciliation jobs if the keeper signer is configured. The caller must supply `Authorization: Bearer <INDEXER_CRON_TOKEN>`. For v2 validation, set the IDs from `deployments/testnet-trust-v2-validation.json` and `INDEXER_START_LEDGER=5548617`; check `getHealth` first because the public RPC may already have dropped that ledger.

`POST /api/internal/stellar-indexer/rebuild` uses the separate rebuild token. It acquires all three checkpoint leases, refuses unprocessed events, replays escrow transitions from archived payloads, reads current Passport state with observation time, then replaces only the six chain read models in one fenced transaction. It keeps raw events, reconciliation jobs and old off-chain business metadata. Run it after fixing a projection bug or restore, never to hide a history gap. The 10,000-event limit is intentional.

## Recovery and alerts

1. On `HISTORY_GAP`, stop the cron and preserve the checkpoint. Obtain archival ledger events from a full-history source or recover a verified backup. Do not reset the cursor to `oldestLedger` and claim complete history.
2. On `DeadLetter`, inspect `ChainEvent.errorCode` and the immutable event identity. Correct the decoder or contract configuration, then rerun the cron; the checkpoint did not advance. Do not edit event payloads.
3. Investigate open `ChainMismatchAlert` rows using direct `get_opportunity` and `get_position` calls. A mismatch may mean the indexer is behind, the contract state changed between reads, or the projection is corrupted. Do not display the mismatched position as reconciled.
4. `ReputationReconciliation` reaches `Reconciled` only after escrow `reported=true`, score's loan marker and a readable Passport. A frozen Passport waits for reactivation. Missing/revoked Passport, outcome mismatch, or a v2 ABI without retry goes to `ManualReview`. An RPC timeout is `Retrying`; the worker queries transaction status and on-chain state before creating another signed transaction.
5. The keeper signer must permit only the configured keeper address and network. The worker checks the on-chain keeper role and verifies the returned Ed25519 signature before submission.

## Migration and activation gate

The earlier WS-03 migration was reported as applied to one Neon URL. A read-only `prisma migrate status` showed 11 applied migrations and no pending migration before this amendment; the URL's development/preview/production role was not established. Migration `20261104010000_indexer_reliability` adds only audit rotation, observation time and credential expiry columns/index. An operator must identify the environment, review drift and backups, and apply it before starting the amended admin service. This PR does not migrate Neon.

The source includes no configured scheduler, alert destination, archival provider or keeper signer. The deployed v2 ABI cannot retry reputation and requires `ManualReview`. Fixture tests do not prove live funding or settlement.

## QA and deployment order

From the repository root:

```bash
cargo test --manifest-path packages/soroban/Cargo.toml
pnpm --filter @fondealo/database test
pnpm --filter @fondealo/admin test
pnpm --filter @fondealo/web test
pnpm typecheck
pnpm lint
```

Apply migrations only to the intended database environment with its direct URL configured:

```bash
pnpm --filter @fondealo/database exec prisma migrate status --schema prisma/schema.prisma
pnpm --filter @fondealo/database exec prisma migrate deploy --schema prisma/schema.prisma
```

Then verify the actual migration status, start the indexer with v2 IDs for read-only event recovery, and compare indexed Passport/score state against contract reads. Deployment of v3 contracts and keeper signing is a separate authorized rollout. Until it occurs, no automatic reputation retry is available on Testnet.
