# ADR-0019: Hybrid contract upgradeability — Passport and Score upgradeable, Escrow immutable and versioned

**Status:** Proposed, 2026-12-18. **Nothing in this ADR is implemented and nothing is authorized on Mainnet.**
It records a design decision so that later work has a reference; the capability it describes is activated only
after the gates in section "When this is implemented and activated" are met. It is written now and
implemented later on purpose: that staging is decision D3 of the roadmap.

**Decision record:** D2 and D3 of the web3 technical roadmap (2026-12-18). Extends
[ADR-0012](0012-contract-initialization-roles-and-funds-safety.md) (roles and funds safety),
[ADR-0013](0013-financing-authorization-and-passport-issuance-v2.md) and
[ADR-0014](0014-event-indexer-and-loan-reputation-v3.md) (event archive). Depends on
[ADR-0018](0018-protocol-tracking-version-policy.md) for the SDK version this can be built on. Addresses risk
R-08 (admin key compromise) and is constrained by it.

## Context: what was verified on 2026-12-18

Read from the source tree at commit `c50a615`:

| Fact | Evidence |
| --- | --- |
| No contract has any upgrade path | `grep -rn "update_current_contract\|upgrade" packages/soroban/contracts packages/soroban/shared` returns nothing |
| Immutability is documented as the operating rule | `docs/testnet-deployment.md:144`: "Contracts are immutable. Run the deployment again: it creates new ids and a new manifest." `docs/adr/0014-event-indexer-and-loan-reputation-v3.md:53`: "Do not replace the v2 IDs … or upgrade a live contract in place" |
| Admin rotation is already two-step | `propose_admin` / `accept_admin` in `business_passport` and `credit_score` (ADR-0012) |
| Contract addresses are hard state, not configuration | `credit_score` stores `DataKey::Passport`; `loan_escrow` stores `Passport`, `Score`, `Token` and `Keeper` in instance storage, set in `__constructor` |
| Addresses are also configuration in three more places | `NEXT_PUBLIC_PASSPORT_CONTRACT_ID`, `NEXT_PUBLIC_SCORE_CONTRACT_ID`, `NEXT_PUBLIC_ESCROW_CONTRACT_ID` (`.env.example`), `ISSUANCE_CONTRACT_ID` (`apps/admin/src/app/api/internal/passport-issuance/route.ts`), and `deployments/testnet.json` |
| A public reader already depends on a fixed address | `apps/web/src/app/verificar/[address]/page.tsx` verifies a Passport on-chain through `config.passportContractId` (`apps/web/src/lib/data/passport-verification.ts:37`), with no account needed |
| Read models are keyed by address | `packages/database/prisma/schema.prisma`: `@@unique([network, contractId])`, `@@unique([network, contractId, txHash, eventPosition])`, `@@unique([network, contractId, opportunityId])` |
| The Escrow really custodies value | `fund`, `release`, `repay`, `default`, with per-opportunity `Map<Address, i128>` positions and a `set_paused` switch |
| Passport and Score hold data that is expensive to recreate | Passports and credentials live in persistent storage keyed by `DataKey::Passport(business)` and per-credential kind; Score keeps a per-loan "already reported" record |

**What a change costs today.** Any ABI change is a redeploy with new contract ids. That means: rewiring
`reputation_manager` and `reporter`, changing four or more environment variables in Vercel, committing a new
manifest, and keeping the old read models alive because projections are keyed by `contractId`. Identity and
history do not move with it: a new Passport contract starts empty.

## Decision

A hybrid model, decided per contract by what the contract holds.

### Passport and Score: upgradeable, under multisig and timelock

`business_passport` and `credit_score` gain an upgrade path:

- `propose_upgrade(new_wasm_hash)` — admin only. Stores the hash with `ready_at = current_ledger + TIMELOCK`
  and emits a public event carrying the hash and `ready_at`.
- `apply_upgrade()` — admin only, and only at or after `ready_at`. Calls
  `env.deployer().update_current_contract_wasm(hash)` and emits the applied event.
- `cancel_upgrade()` — admin only, at any time before it is applied.
- `upgrade_pending()` — public read, so anyone can see a pending change without an indexer.

Three properties are part of the decision, not implementation detail:

1. **The admin is a multisig account, not a key.** Until it is, the functions are not enabled on any network
   that holds real value.
2. **The timelock is non-zero and public**, so a business or an investor can see a pending change and react
   before it takes effect. The exact number of ledgers is set when this is implemented.
3. **Every proposal and application emits an event with the wasm hash**, the indexer projects it, and an alert
   fires on a proposal. An upgrade that nobody noticed is the failure mode this prevents.

**Why these two.** They store identity and history whose migration is expensive or impossible to do honestly,
and other contracts hold their addresses in instance storage, so the address has to stay stable for
composability — the point of the Passport is that a third party can read it at a fixed address.

### Escrow: immutable and versioned

`loan_escrow` gets no upgrade function. Instead:

- A loan ends on the version it was created on. No migration of live positions, ever.
- A new version is a new deployment, used only for new opportunities.
- The manifest lists escrow versions, which one is current for new loans, and which remain live for existing
  ones; the indexer keeps reading all of them, which its per-`contractId` keying already allows.

**Why not.** It custodies investor funds. Immutability is the strongest promise available to an investor, and
ADR-0012 already covers the emergency case without rewriting logic: `set_paused` "stops new opportunities,
funding and releases but never repayments, defaults or cancellations"
(`docs/adr/0012-contract-initialization-roles-and-funds-safety.md:27`), and `cancel` / `force_cancel` refund
every investor their exact contribution.

### Schema evolution rule

Since soroban-sdk 28, a `#[contracttype]` struct tolerates extra or missing fields when decoding (CAP-86).
That makes additive evolution viable without a hand-written migration, and the rule follows from it:

- Fields may be **added**. Fields may not be reordered, retyped or given new meaning under the same name.
- A removed field stays reserved; its name is never reused for something else.
- An upgrade never silently rewrites business state. If data has to change shape, the new code reads both
  shapes, and any rewrite is an explicit, auditable call — not a side effect of `apply_upgrade`.

### What "upgradeable" explicitly does not grant

- No power to move funds. The Escrow is out of scope and the Passport and Score hold no balances.
- No change to the meaning of an issued credential without a new ADR.
- No change to role separation: issuer, keeper and authorizer stay distinct accounts (ADR-0012).
- No path to re-issue or alter a revoked credential without an event trail.

## When this is implemented and activated (D3)

| Stage | Condition |
| --- | --- |
| ADR written | Now, 2026-12-18. Costs nothing and settles the direction. |
| Implemented and tested | After the SOW 2 sprint. Out of its 192 hours; it is not sprint scope. |
| Rehearsed on Testnet | An upgrade exercised end to end, including schema change and rollback, with the events verified in the indexer. |
| Activated with real value | Only with an independent security audit with no critical findings open, a multisig admin, a non-zero timelock, a tested operational pause, and before any Mainnet launch — never after it. |

This ADR is a design criterion, not a verified fact. It depends on an independent security review and on how
much admin trust investors and regulators accept. If that review rejects the model, the fallback is the status
quo: everything immutable, redeploy for every change.

## Risk analysis

| Risk | Without this ADR (today) | With it | Mitigation |
| --- | --- | --- | --- |
| Compromised admin key rewrites the Passport | Today it cannot change the logic, but within the current ABI it can already rotate the issuer and the reputation manager, and a compromised issuer can mint false Passports (R-08) | **The blast radius grows to arbitrary logic** | Multisig, timelock, public event with the wasm hash, indexer alert, external audit before activation |
| Identity and history lost on an ABI change | Present: a new Passport contract starts empty | Resolved for Passport and Score | — |
| Investor funds affected by a logic change | Impossible | Still impossible | Escrow stays immutable |
| Silent state corruption by a bad upgrade | n/a | Possible | Additive-only schema rule, migration rehearsal on Testnet with rollback, no implicit rewrites |
| Trust model becomes harder to explain | n/a | Present | Disclose plainly: the Passport is upgradeable by a multisig with a timelock, the escrow is not |
| Operational drift between versions | Present: every redeploy touches env and manifest | Reduced for Passport and Score, unchanged for Escrow | Manifest as the single source of addresses (D4) |

## Alternatives considered

- **Everything immutable (the status quo).** Rejected as the end state: every ABI change abandons the
  Passport's identity and history and breaks the fixed address that composability depends on. It stays the
  fallback if the audit rejects upgradeability.
- **Everything upgradeable, Escrow included.** Rejected: it would let an admin rewrite the rules that govern
  money already deposited. No timelock makes that acceptable to an investor.
- **Proxy or delegate pattern.** Rejected: Soroban supports native wasm replacement at a stable address, so a
  proxy adds a hop and a second failure mode for no gain.
- **On-chain registry of contract addresses.** Out of scope here and rejected for now in D4: with Passport and
  Score at stable addresses, the manifest plus generated environment variables solve address discovery, and a
  registry would be another upgradeable contract to secure.
- **Implement it inside the SOW 2 sprint.** Rejected: it is outside the agreed scope and it changes the trust
  model, which demands multisig, timelock and independent review first.

## Consequences

- Two ADR-level promises become explicit and public: the Passport can change, the escrow cannot. Both have to
  be stated to businesses and investors in plain language, not only in this file.
- The audit scope grows: the upgrade authority, the timelock and the schema rule all have to be reviewed.
- The admin multisig, already listed under R-08, becomes a hard prerequisite instead of an improvement.
- The indexer gains a new responsibility — projecting upgrade events and alerting on a proposal — which lands
  with the durable-worker work in D6.
- Escrow redeploys keep their current cost: new ids, new env variables, new manifest entry, old read models
  retained.
- `docs/testnet-deployment.md:144` will need rewording when this is implemented, since it states that contracts
  are immutable without qualification. `deployments/README.md:47` already carries the convention the versioned
  Escrow extends ("Never edit a deployed contract's row to point at new ids"); it needs a way to express that
  a deprecated escrow stays live for the loans created on it.
