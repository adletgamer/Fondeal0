# ADR-0018: Protocol-tracking version policy for the Soroban and Stellar toolchain

**Status:** Accepted, 2026-12-18. Governs the toolchain for SOW 2 milestones M1 to M5. It **supersedes the
version numbers named in the SOW** (soroban-sdk 28.0.0, stellar-cli 28.1, `@stellar/stellar-sdk` 17.2.1), not
its scope. It authorizes no Testnet redeploy by itself (that is week 2 of the sprint) and no Mainnet work at
all (ADR-0012 and the Mainnet gate still apply).

**Decision record:** D1 of the web3 technical roadmap (2026-12-18). Builds on the M0 baseline,
[`docs/upgrade-baseline-2026-12-18.md`](../upgrade-baseline-2026-12-18.md) (PR #56). Numbering note: `0013` is
used by two ADRs in this repository; this one continues from ADR-0017.

## Context: what was measured, and when

The M0 report compared the repository against the release notes. This ADR adds live checks of the network and
the registries, run on 2026-12-18 from the owner's machine.

### Live network

| Check | Command | Result |
| --- | --- | --- |
| Testnet protocol | `getVersionInfo` on `https://soroban-testnet.stellar.org` | `protocolVersion: 30`, RPC `30.0.1`, captive core `stellar-core 30.0.0` |
| Testnet ledger | `getLatestLedger` on the same RPC | `protocolVersion: 30`, sequence 6316430 |
| Mainnet protocol | `GET https://horizon.stellar.org/` | `current_protocol_version: 30`, core `stellar-core 30.0.0`, Horizon `30.0.1` |

The assumption the M0 report could not verify — that the network still runs Protocol 30 — is now verified for
both networks. **Testnet and Mainnet run Protocol 30 (Bell).**

### Latest stable releases

| Component | Source checked 2026-12-18 | Latest stable |
| --- | --- | --- |
| soroban-sdk | crates.io API, `max_stable_version` | **30.1.0** |
| `@stellar/stellar-sdk` | npm `latest` tag (`pnpm view`) | **17.5.0** |
| stellar-cli | GitHub releases, `releases/latest` | **v30.1.0**, published 2026-12-15 |

This corrects one figure in the M0 report, which recorded stellar-cli 30.0.1 from a 2026-11-17 snapshot of the
releases page. 30.1.0 shipped since.

### What the repository declares today

| Component | Declared | Where |
| --- | --- | --- |
| soroban-sdk | `"27"` (lock 27.0.6) | `packages/soroban/Cargo.toml:12` |
| `@stellar/stellar-sdk` | `16.3.0` (exact) | `apps/admin/package.json:28` |
| `@stellar/stellar-sdk` | `^16.3.0` (range) | `packages/sdk/package.json:27` |
| stellar-cli in CI | `28.1.0`, `cargo install --locked` | `.github/workflows/deploy-testnet.yml:58` |
| stellar-cli used for the live deploy | `stellar 28.0.0` | `deployments/testnet.json` (`stellarCli`) |
| Rust | `1.93.1`, target `wasm32v1-none` | `rust-toolchain.toml` |
| Node | `>=22` | `package.json:9` |
| pnpm | `10.28.0` | `package.json:7` (`packageManager`) |

The repository is therefore three protocol generations behind on the contract SDK and two on the JS client,
while the clients are the components that must parse the new ledger format.

## Decision

### 1. The target is the live protocol, with exact versions per component

M1 to M5 target **Protocol 30**:

| Component | Target | How it is pinned |
| --- | --- | --- |
| soroban-sdk | **30.1.0** | `soroban-sdk = "30.1.0"` in `[workspace.dependencies]`; `Cargo.lock` is the effective pin and is committed |
| stellar-cli | **30.1.0** | `cargo install --locked stellar-cli --version 30.1.0` in CI, and the same version in every deploy manifest |
| `@stellar/stellar-sdk` | **17.5.0** | exact `17.5.0` in applications (`apps/admin`), `^17.5.0` in the library (`packages/sdk`), keeping the existing convention |
| Rust | **1.93.1** (unchanged) | `rust-toolchain.toml`; soroban-sdk 30.1.0 requires `rust-version` 1.91.0, so no toolchain move is needed |
| Node | **`>=22.12.0`** | `package.json` `engines`; JS SDK 17 requires it and `>=22` is too loose |

Exact numbers, not ranges, because a redeploy must be reproducible from the manifest: the wasm hash recorded in
`deployments/testnet.json` is only meaningful if the SDK and CLI that produced it are known.

### 2. Freshness rule for the day the sprint starts

The numbers above are a snapshot. On the first day of M1, and before every later protocol-driven upgrade:

1. Re-run `getVersionInfo` against Testnet and read `current_protocol_version` from Horizon.
2. Re-read the three registries (crates.io, npm, GitHub releases).
3. Adopt the **latest stable release that supports the live protocol and was published at least 7 days
   earlier**. The 7-day margin avoids shipping on a release that is withdrawn or patched within days; it is a
   guard, not a rule against being current.
4. Record what was found in the milestone report, including the case where nothing changed.

Applied to the numbers above: stellar-cli 30.1.0 was published on 2026-12-15, three days before this ADR, so it
does not clear the margin today. It clears it well before the first day of M1 (2027-01-05), which is when the
rule is actually applied. If it had been withdrawn by then, the rule points at 30.0.1 instead.

If a newer stable version appears mid-sprint, it does not interrupt the sprint. It is recorded and scheduled.

### 3. Upgrade order: clients first, contracts second, redeploy third

1. **JS SDK and indexer** (`packages/sdk`, `apps/admin`, the indexer routes). The live app may already
   mis-parse current Testnet responses with 16.3.0; the M0 report lists the specific code that JS SDK 17
   breaks: `xdr.ScMapEntry` / `xdr.DecoratedSignature` constructors, `Buffer` assumptions where the SDK now
   returns `Uint8Array`, and the new map-key sort in `nativeToScVal` / `scvSortedMap`.
2. **Contracts** (soroban-sdk 30.1.0, stellar-cli 30.1.0), rebuilt and retested.
3. **Redeploy** to Testnet, in week 2, under ADR-0012's role separation.

Each step lands as its own change so a failure is attributable to one layer.

### 4. Evidence required before each step is called done

| Step | Evidence |
| --- | --- |
| JS SDK | `pnpm turbo run typecheck test` green, including the Prisma-dependent packages, which M0 could not measure in the sandbox; signing and indexer tests green |
| Contracts | `cargo test --workspace --locked` with **83 tests** passing (32 + 13 + 38 in the M0 baseline), and the public interface compared before and after with `scripts/capture_interface_baseline.sh`: identical, or every difference named and justified |
| Redeploy | New manifest with contract ids, wasm hashes and the exact `stellarCli` string; `verify_testnet.sh` green against the new ids |

An interface difference is not a blocker by itself. An unexplained one is.

### 5. Cadence after the sprint

- **Clients and indexer** are aligned with each new protocol before the Mainnet vote for it, i.e. during the
  Testnet window.
- **Contracts** move only when the ABI changes or a security fix requires it. A protocol bump alone is not a
  reason to redeploy: existing contracts keep running across the Bell upgrade.
- The repository must stop learning about protocol changes by accident. Automating this — Renovate for cargo
  and npm, plus a daily job comparing the live `protocolVersion` against what the repository declares — is
  phase 5 work in the roadmap and is **not** part of this ADR's acceptance. This ADR only states that until
  that job exists, the freshness rule in section 2 is run by hand at each milestone.

## Consequences

- The SOW's version numbers are superseded. The Chapter Lead has to be told in writing that Deliverable 1
  keeps its scope (upgrade the toolchain, rebuild, retest, redeploy) and only its target numbers change,
  because the network now runs Protocol 30 while the SOW's numbers target Protocol 29.
- M1 carries more risk than a one-minor-version bump: soroban-sdk 27 to 30 crosses 28.0.0, which had
  incompatible changes, and JS SDK 16 to 17 rebuilt XDR on `@stellar/js-xdr` v5.
- `apps/admin` and `apps/web` have **no trustworthy JS baseline yet**: the sandbox could not reach
  `binaries.prisma.sh`, so `prisma generate` never ran and those packages failed for environment reasons. The
  baseline must be retaken on the owner's machine before M1 starts, or a regression there will be invisible.
- Node `>=22.12.0` may invalidate a local Node installation; CI and Vercel already run 22 or newer.
- Deploy manifests gain meaning: the `stellarCli` string becomes part of the reproducibility claim, not a note.

## Alternatives considered

- **Pin the SOW's numbers (28.0.0 / 28.1 / 17.2.1).** Rejected: those are the Protocol 29 versions. Shipping
  them would leave the repository one protocol behind on the day the sprint ends, and the client-side parsing
  problem that motivates the upgrade would not be fixed.
- **Upgrade the contracts first, clients afterwards.** Rejected: contracts keep working under Bell, clients do
  not necessarily. Doing contracts first also means a redeploy before the readers are known to work.
- **Stay on the `lts-16` line of the JS SDK (16.4.1).** Rejected: it is a maintenance line of the pre-17
  series, it does not remove the XDR migration, and taking it only defers that work to a milestone with less
  time for it.
- **Track `latest` automatically with no freshness margin.** Rejected: a same-day release can be withdrawn,
  and a financial application should not be the one finding that out.
- **Upgrade only when someone notices.** Rejected: that is the status quo, and it produced a three-generation
  gap in two months.

## Follow-ups this ADR does not decide

- Contract upgradeability — [ADR-0019](0019-hybrid-contract-upgradeability.md) (D2 and D3).
- Address discovery from `deployments/testnet.json` instead of an on-chain registry (D4).
- Renovate and the protocol-drift alert job (D5, phase 5).
- A durable indexer worker and a dedicated RPC with a fallback (D6, phase 5).
