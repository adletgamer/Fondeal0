# ADR-0014 — Shared Soroban event archive and loan-specific reputation (v3)

Status: **implemented in source; v3 contracts not deployed**. Builds on [ADR-0013](0013-financing-authorization-and-passport-issuance-v2.md). This ADR records an ABI change, not an assertion that the deployed Testnet contracts have changed.

## Verified starting point

- The Testnet v2 manifest identifies three contracts, but its escrow exposes only `get_opportunity(id)` and `get_position(id, investor)`. The TypeScript SDK previously called `list_opportunities` and `get_positions`, neither of which exists in the Rust ABI.
- `apps/web/src/lib/actions/opportunities.ts` moved money in a PostgreSQL test ledger. That ledger is a simulation. It is now disabled unless `ENABLE_OFFCHAIN_FINANCE_DEMO=true`; its messages identify simulated balances.
- The old escrow settled funds even if `credit_score` failed, emitting `reputation_not_reported`. It kept no retryable loan outcome. The old score API accepted repeat calls without a loan key.
- A read-only Testnet RPC `getHealth` call on 2026-11-04 returned `oldestLedger=5428162`, `latestLedger=5549121`, about seven days of history. A read-only `getEvents` call for the v2 contract IDs returned XDR topics and values, transaction hashes, contract IDs, ordered event IDs and a page cursor. Retention is a provider property that must be checked on every run, not a guarantee for future dates.
- A live indexer QA against the isolated v2 Testnet IDs archived **11 confirmed events** in the configured Neon database, rebuilt the projections from that archive, and read Passport #1 back from its contract. It found **0 escrow opportunities** in those v2 contracts. This is an observed state of that deployment, not proof of marketplace funding.

## Decision

```mermaid
flowchart LR
  Stellar[Stellar Testnet] --> RPC[Soroban RPC getEvents and contract reads]
  RPC --> Indexer[One indexer: Passport, Score, Escrow]
  Indexer --> Archive[(Immutable event archive)]
  Indexer --> Models[(Rebuildable PostgreSQL projections)]
  Models --> Web[Investor and business read views]
  Indexer --> Jobs[(Reputation reconciliation jobs)]
  Jobs --> Worker[Keeper signing worker]
  Worker --> Stellar
```

One cursor is stored per network and contract. An event is identified by network, contract, transaction hash and RPC event ID. The raw event and its projection commit in one database transaction. Duplicate delivery cannot insert a second cash flow or score event. A failure is persisted as a `DeadLetter` and stops that contract's cursor. If the saved ledger predates the RPC's `oldestLedger`, ingestion stops with `HISTORY_GAP` and never silently skips events.

`ChainOpportunity`, `ChainPosition`, `ChainCashFlow` and `ChainScoreEvent` hold event-derived chain facts. `ChainPassport` and `ChainCredential` hold explicitly timed current contract observations. Titles and narratives stay in the existing `Opportunity` table and are joined only by on-chain ID and business wallet. Direct contract reads compare principal, collateral, funding, repayment and status with the projection; mismatches create `ChainMismatchAlert` rows. A bounded archive replay rebuilds the read models without deleting the raw events or the operational reconciliation jobs.

## PR #31 reliability amendment

- Projection transactions renew the checkpoint lease with the owner and valid expiry inside the same database transaction. A stale worker cannot write projections or advance a cursor. Rebuild locks all three checkpoints during its atomic swap. Reconciliation job transitions use conditional owner and expiry checks. An already submitted Soroban transaction may confirm after a worker loses its lease; the loan-specific on-chain marker is the final duplicate guard.
- Reconciliation claims also require the status and `updatedAt` version observed at selection time, preventing a delayed worker from reclaiming a job another worker moved to `ManualReview`.
- Escrow history is reconstructed in event order from `created`, `funded`, `released`, `repaid`, `defaulted` and `cancelled` payloads. Current contract reads supply only immutable terms absent from v2 events. Missing or contradictory events fail replay. Financial `lastLedger` and `lastTxHash` identify the transition that produced the stored values.
- Passport event payloads do not contain every historical field. Passport and credential projections are current contract observations with `observedAt` separate from the last archived event identity. They must not be read as historical snapshots. Credential expiry is reevaluated on each indexer run.
- Decode errors and unknown event topics create durable dead letters without advancing the cursor. Score and loan score events correlate in either delivery order using transaction, business and resulting score.
- Marketplace pages filter before pagination, verify each of 20 displayed rows directly against Escrow, and return unavailable for any open alert or discrepancy. Investor positions and business views follow the same rule. A persisted audit offset rotates the five-row comparison window across all opportunities.
- The business dashboard reads repayment deadlines from Escrow's `due_at` only after release; metadata creation time is never used as a loan due date. Business lists above 20 and investor position lists above 100 currently fail unavailable rather than show truncated financial totals; pagination for those views remains operational follow-up.
- The marketplace's status filter applies in the database before paging. Existing risk/APR/term controls remain explicitly page-local until a later server-filter design is validated; the UI does not claim a global filtered result.
- Migration `20261104010000_indexer_reliability` is additive; the preceding migration stays unchanged. The available Neon URL reported all 11 earlier migrations applied, but its environment role was unknown. The new migration was not applied to Neon.

## Contract ABI v3

- Escrow stores an immutable `ReputationOutcome` per `(escrow contract, opportunity ID)`: business, repayment/default outcome, on-time and external funding facts, settlement timestamp and reported flag. `retry_reputation(id)` is keeper-only and supplies no new score parameters. `get_reputation(id)` exposes its state. `reputation_reported` confirms success.
- Score adds `on_repayment_for_loan` and `on_default_for_loan`. The applied marker is keyed by reporter escrow address and loan ID; a second call returns `LoanAlreadyReported`. `was_loan_reported(escrow, id)` supports reconciliation. `loan_scored` names the loan and reporter.
- Existing `on_repayment`/`on_default` entrypoints are retained for ABI compatibility but only the configured escrow reporter may call them. The v3 escrow exclusively calls the loan-specific entrypoints.
- The v3 `created` event adds APR and term; `released` adds due time. The indexer also supports v2 events by reading the current escrow state. No KYB document or personal information enters these events.
- Settlement and reputation use a synchronous cross-contract call. If the score call fails, settlement remains valid and the original outcome is stored for retry. A successful score update, marker and escrow reported flag share the same transaction atomicity.

## Migration strategy

Deploy **new** v3 score and escrow contracts in an isolated validation environment after review. Wire the Passport reputation manager to the new score and the new score reporter to the new escrow, with separate admin, keeper and authorizer roles. Do not point a v3 escrow at the deployed v2 score: its loan-specific methods do not exist. Do not replace the v2 IDs in `deployments/testnet-trust-v2-validation.json` or upgrade a live contract in place. Historical v2 loans with missing reputation reporting cannot use v3 retry and require `ManualReview` with evidence from chain transactions and Passport state. Preserve old read models by network and contract ID during cutover. A rollout needs an explicit funding and signer plan; no contract was deployed under this ADR.

## Limits and consequences

- The public RPC's short event history requires a durable archive and frequent ingestion. A gap older than retained history requires an archival ledger source or manual reconstruction; current contract state alone cannot prove every historical contribution.
- Rebuild is bounded to 10,000 archived events in one transaction. Larger histories need a versioned shadow projection and archival ingestion before production scale.
- A rebuild whose preparation outlives the checkpoint lease aborts rather than publishing partial projections. A shadow-table approach is required for larger archives.
- Soroban persistent entries still need signed TTL maintenance. The existing `maintain_opportunity` can extend escrow loan and outcome entries, but a scheduled keeper and score marker maintenance are not yet configured. Until then, prolonged inactivity can make historical state unavailable.
- Neither this ADR nor green unit tests prove investor payouts, active financing or end-to-end Testnet funding. The deployed v2 test asset has no validated user trustline, and the wallet signing flow and underwriting authorization issuance are not yet wired for live financing.
