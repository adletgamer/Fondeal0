# ADR-0013: Financing authorization and atomic Passport issuance v2

**Status:** Validation implementation, 2026-11-04. Local tests and isolated v2 Testnet deployment pass; application and database migration remain pending.

## Observed baseline

- `loan_escrow.create` required business authentication and an active Passport with accepted KYB, but no underwriting decision, principal/term/APR limits, expiry or one-use nonce. Calling the contract directly bypassed `canRequestFinancing()` in PostgreSQL.
- `business_passport.issue`, `add_credential` and `set_kyb` existed on-chain. `PassportClient` exposed only reads. The admin back-office still has `authenticatesStaff`, `persistsDecisions` and `queuesPassportIssuance` disabled. No real staff approval is currently persisted by its UI.
- The web opportunity action creates an open PostgreSQL ledger record. It does not sign or submit a Soroban transaction. Its current UX must not be described as on-chain financing.

## Authorization choice

| Approach | Security | Cost and complexity | Soroban compatibility |
| --- | --- | --- | --- |
| A. Issuer-authorized on-chain registry | Escrow reads an authorization under its own storage before `create`, then consumes it in the same invocation. The contract, not the web app, enforces terms. The authorizer key is high privilege and requires separation and audit. | One issuer transaction before the business creates an opportunity; storage and TTL maintenance costs. | Direct `require_auth` role check and persistent entries are simple to audit. |
| B. Signed financing permit | Business submits a permit signed by an underwriting authority; escrow verifies domain, signature, expiry and nonce. Avoids a preliminary issuer transaction. | More complex signature encoding, key rotation, revocation registry and nonce storage. Verification still costs resources and replay markers still need TTL maintenance. | Feasible, but contract auth and permit-domain design require more review and test vectors. |

**Decision for v2:** A. The explicit on-chain registry is easier to inspect and revoke for this MVP. This does not make the backend's underwriting decision independently true: only the designated authorizer can attest a decision, so staff authorization and signer control remain critical.

## Contract changes and invariants

- `loan_escrow` ABI v2 adds a distinct `authorizer` constructor role, `authorize_financing`, `revoke_financing`, `get_authorization`, and `maintain_opportunity`. Authorization binds business wallet, opaque decision/policy hashes, one-use nonce, maximum principal/term/APR and expiry. Issuing the same nonce twice is rejected. `create` checks and consumes it before collateral transfer. `fund` and `release` reject stale or revoked authorization. `force_cancel` permits refunds when eligibility or authorization disappears.
- `create`, `fund` and `release` also require a current on-chain `KYB` credential, not just an accepted status field. No KYB documents, tax IDs or reviewer names are stored on-chain.
- `business_passport` ABI v2 adds `issue_with_credential`: one issuer-authorized call creates both Passport and KYB commitment. Its existing public methods remain for compatibility, but the worker must use the atomic call.
- The authorization registry uses persistent storage. A keeper must extend TTL for authorization, nonce and opportunity keys before archival. Loss of a nonce marker fails closed; restoration requires an explicit recovery procedure. A keeper cron and TTL alerting are required before enabling real value.
- Hard safety bounds in v2 are principal 1,000,000 token units, term 720 days and APR 6,000 bps. Policy approval may be stricter. Any product or jurisdiction change to these bounds requires ABI/policy review.

## Off-chain decision and issuance pipeline

- `UnderwritingDecision.maxAprBps` is nullable for historical rows. Missing APR approval fails closed. New approval writers must record it with principal, term, expiry, reviewer, policy version and evidence references.
- `PassportIssuance` is a unique-per-business durable outbox with `Pending → Approved → ReadyToSign → Submitted → Confirmed → Reconciled`, plus retry and manual review states. An append-only event row accompanies every transition. The discovery scanner recovers approvals written before the outbox hook exists; a future real approval writer should enqueue in the same PostgreSQL transaction.
- The worker re-reads the latest KYB and underwriting decisions, reviewer status, evidence and salted commitment before signing. Its signing service signs only a Stellar transaction hash, and the worker verifies the signature against the issuer address read from the contract. The signing service's key and access token stay outside PostgreSQL.
- Signed XDR and its hash are persisted before submission. On timeout, the worker queries the transaction and contract state; it resubmits the *same* signed envelope. It never creates another signed transaction for an uncertain submission. PostgreSQL projects a Passport only after the confirmed transaction and matching Passport/credential are read back from chain.
- The worker endpoint is disabled unless an explicit scheduler token, contract ID, network, issuer address, RPC URL and signer service are configured. Production-network issuance has a separate explicit switch. The back-office capability flag remains false until real authenticated decision writes and scheduler/signing infrastructure exist.

## Migration and deployment plan

1. Apply the versioned Prisma migration to a disposable database, then approved Testnet staging. Do not backfill `maxAprBps` by guessing. Historical approvals require a new risk decision.
2. Build Wasm reproducibly and record source commit, toolchain, Wasm hash and ABI version. Deploy a **separate v2 Testnet stack** under new aliases and a new manifest; preserve `deployments/testnet.json` and all v1 roles/IDs. The new escrow constructor requires the separate authorizer role.
3. Validate v2 with test identities: unauthorized issuer, direct `create` bypass, expired/revoked/replayed authorization, excessive terms, atomic Passport issuance, worker timeout recovery, credential readback and TTL maintenance.
4. Inventory v1 Passport holders and open escrow obligations before switching any application endpoint. Re-issue only against the original real decisions and chain evidence; keep v1 escrow available until every obligation settles or is safely unwound. Never overwrite a public contract ID in place.
5. Switch app configuration only after the authorization issuer, wallet signing, chain indexer/reconciliation and observed Testnet end-to-end flow are operational. A PR merge is not the migration itself.

## Current blockers

- The back-office has no live staff sign-in or persisted approval action, so an actual submitted business cannot yet produce an eligible issuance outbox row.
- No issuer signing service or scheduler is configured in this repository. Environment variable names are documented in the issuance route; values must come from a managed secret store.
- The web opportunity, funding and repayment flows still use the PostgreSQL ledger. A separate wallet-signed on-chain flow and projection/indexer are required before claiming on-chain financing.
- Automated nonce/opportunity TTL upkeep and v1 obligation inventory are not deployed. Until then, v2 is validation-only.
