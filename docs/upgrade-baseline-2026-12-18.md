# Toolchain upgrade baseline (milestone M0)

Date: 2026-12-18 · Base commit: `abeaf5a` (main) · Branch: `chore/protocol-29`

This document records the state of the repository **before** any dependency change, the results of the
test suites, and what the official release notes say about the upgrade. It changes no code. Its purpose is
to give the later milestones (M1 to M5) a fixed reference to compare against.

## 1. Finding that changes the target

The SOW names a "Protocol 29 toolchain" (soroban-sdk 28.0.0, stellar-cli 28.1, JS SDK 17.2.1). Checking the
official sources on 2026-12-18 shows that this target is out of date:

| Network | Protocol | Since | Source |
| --- | --- | --- | --- |
| Testnet | 29 | 2026-09-29 | [Stellar software versions](https://developers.stellar.org/docs/networks/software-versions) |
| Mainnet | 29 | 2026-10-01 | same page; [Stellar weekly roundup](https://lumenloop.com/research/stellar-weekly-roundup-week-sep-25-2026) |
| Testnet | **30 (Bell)** | 2026-11-03 | [Introducing Bell](https://stellar.org/blog/developers/introducing-bell-protocol-30-on-stellar) |
| Mainnet | **30 (Bell)** | 2026-11-23 | [Bell upgrade guide](https://stellar.org/blog/developers/bell-protocol-30-upgrade-guide): "Protocol 30 is live on Mainnet" |

Testnet and Mainnet therefore run **Protocol 30**, not 29. Existing contracts keep working (Bell upgrade
guide), but SDKs must be current: Bell changes the ledger header format, and an older JS SDK already fails
to parse some Protocol 29 values (`scvExecutableTag`, reported on JS SDK 16.0.1 in a public PR).

Version facts, each from a source opened on 2026-12-18 unless noted:

| Component | Pinned in this repo | Named in the SOW | Latest stable found | Notes |
| --- | --- | --- | --- | --- |
| soroban-sdk | `"27"` (lock: 27.0.6, soroban-env-host 27.0.1) | 28.0.0 | **30.1.0** (crates.io, `rust-version` 1.91.0) | 28.0.0 targets Protocol 28. 29.0.0 shipped the Protocol 28 runtime by mistake; Stellar's docs list **29.0.1** for Protocol 29. 30.0.0-rc.1 was published 21 Oct. |
| stellar-cli | 28.0.0 used for the 2026-12-04 deploy (`deployments/testnet.json`); CI pins 28.1.0 | 28.1 | **30.0.1** (GitHub releases page, snapshot 2026-11-17) | The Stellar docs list 28.1.0 for Protocol 29. The release page marks 28.1.0 as deprecating the TypeScript bindings command in favour of the JS SDK CLI. |
| @stellar/stellar-sdk | `^16.3.0` (`packages/sdk`), `16.3.0` (`apps/admin`) | 17.2.1 | **17.5.0** (npm `latest`); `16.4.1` is the `lts-16` tag | The Stellar docs list 17.2.0 for Protocol 29. |
| Rust | 1.93.1 (`rust-toolchain.toml`, target `wasm32v1-none`) | n/a | n/a | Sandbox used stable 1.97.0, see section 4. |
| Node | `>=22` | n/a | n/a | JS SDK 17.0.0 requires `>=22.12.0`. |

Decision needed from the owner before M1: pin the versions named in the SOW (28.0.0 / 28.1 / 17.2.1), or
move to the versions that match the live network. See section 6.

## 2. Contract tests (native, `cargo test --workspace --locked`)

Run with Rust 1.97.0 stable on Linux. Full output: `docs/upgrade-baseline/cargo-test.txt`.

| Crate | Tests passed | Failed |
| --- | --- | --- |
| business_passport | 32 | 0 |
| credit_score | 13 | 0 |
| loan_escrow | 38 | 0 |
| fondealo_soroban_shared | 0 (no tests) | 0 |
| **Total** | **83** | **0** |

A text search of `packages/soroban` found no use of the APIs that soroban-sdk 28 removes or deprecates
(`deploy_v2`, `update_current_contract_wasm`, `expiration_ledger`, `experimental_spec_shaking_v2`, `export =`,
`lib =`). Expect few source changes in M2; the main effect is regenerated test snapshots.

## 3. JavaScript baseline (`pnpm turbo run typecheck test --continue`)

12 of 20 tasks passed, 8 failed. Full output: `docs/upgrade-baseline/js-baseline.txt`.

- Passed, among others: `@fondealo/types` (82 tests), `@fondealo/research-db` (4 tests), `@fondealo/sdk`
  and `@fondealo/ui` typecheck.
- Failed: `database`, `research-db` (typecheck), `team`, `admin`, `web`. **Cause: environment, not code.**
  The sandbox cannot reach `binaries.prisma.sh`, so `prisma generate` never ran and every package that imports
  the generated client fails with `TS2307` / `TS2305`. This baseline for `admin` and `web` must be re-taken on
  the owner's machine, where Prisma can download its engines. Until then, M4 cannot be validated for those apps.

Code that M4 will have to touch, found in `packages/sdk/src` and `apps/admin/src`:

- `new xdr.ScMapEntry(...)`, `new xdr.DecoratedSignature(...)` and `xdr.ScVal.*` constructors: JS SDK 17 rebuilt
  XDR on `@stellar/js-xdr` v5 (unions are discriminated classes; factory calls replace some constructors).
- `Buffer` used for hex and signature bytes: JS SDK 17 returns `Uint8Array` from `hash()`, `Keypair.sign` and
  `StrKey.decode*`. `Buffer.from(...)` on input is still accepted; `.toString('hex')` on SDK output is not.
- `nativeToScVal` and `scvSortedMap` now sort map keys by ScVal type, then value (17.2.1). Check any code that
  compares encoded maps or hashes them.

## 4. Public contract interface (from source)

Exported from the `pub fn` items of each `#[contractimpl]`; this is **not** the on-chain interface.

- `business_passport` (26): `__constructor`, `set_issuer`, `set_reputation_manager`, `propose_admin`,
  `accept_admin`, `pending_admin`, `issue`, `issue_with_credential`, `get`, `exists`, `is_active`, `set_kyb`,
  `apply_reputation`, `update_metadata`, `freeze`, `unfreeze`, `revoke`, `add_credential`,
  `is_credential_valid`, `revoke_credential`, `get_credential`, `credentials`, `bump_ttl`, `admin`, `issuer`,
  `reputation_manager`.
- `credit_score` (14): `__constructor`, `on_repayment`, `on_default`, `on_repayment_for_loan`,
  `on_default_for_loan`, `was_loan_reported`, `preview`, `set_reporter`, `propose_admin`, `accept_admin`,
  `pending_admin`, `admin`, `reporter`, `passport`.
- `loan_escrow` (29): `__constructor`, `authorize_financing`, `revoke_financing`, `get_authorization`,
  `maintain_opportunity`, `create`, `fund`, `release`, `repay`, `default`, `cancel`, `force_cancel`,
  `set_paused`, `paused`, `propose_admin`, `accept_admin`, `pending_admin`, `passport`, `score`, `token`,
  `get_opportunity`, `get_position`, `get_reputation`, `retry_reputation`, `admin`, `keeper`, `authorizer`,
  `set_authorizer`, `set_keeper`.

Current Testnet deployment (2026-12-04, `deployments/testnet.json`): PASSPORT `CDNOZY7I…BTMC`, REPUTATION
`CBBJMZGC…Z4XT`, ESCROW `CCZOPJBP…FJ2R`. Wasm hashes are recorded in that file.

## 5. What could not be done in the sandbox

| Item | Why | How to complete it |
| --- | --- | --- |
| `stellar contract inspect` per contract | No `wasm32v1-none` target (`static.rust-lang.org` is blocked), so no wasm can be built, and no wasm file is committed in the repo. The stellar-cli was not installed. | Run `scripts/capture_interface_baseline.sh` on the owner's machine (stellar-cli installed) and commit its output to `docs/upgrade-baseline/interface/`. |
| Rust 1.93.1 pinned toolchain | Same blocked host. The sandbox used the stable 1.97.0 it already had (`RUSTUP_TOOLCHAIN=stable`). Test results are unaffected, wasm size and hashes are not comparable. | Re-run on the owner's machine with the pinned toolchain. |
| Prisma-dependent JS tasks | `binaries.prisma.sh` is blocked. | Re-run `pnpm install && pnpm turbo run typecheck test` locally. |
| Live Testnet protocol check | The sandbox has no Testnet egress. The protocol facts in section 1 come from Stellar's own pages, not from a live RPC call. | Run `stellar network health --network testnet` or `curl https://horizon-testnet.stellar.org/` and check `current_protocol_version`. |

## 6. Recommendation for M1

1. Target **Protocol 30** versions, not the 28 / 28.1 / 17.2.1 set: soroban-sdk 30.1.0 (needs Rust 1.91+, the
   repo already pins 1.93.1), stellar-cli 30.0.1 or newer, `@stellar/stellar-sdk` 17.5.0.
2. Upgrade in two steps so a failure is easy to locate: first the JS SDK (17.x), because the live app
   may not parse current Testnet responses with 16.3.0 (not verified here); then the contracts.
3. Do not redeploy to Testnet in this milestone. Redeploying belongs to week 2 of the sprint.
4. Tell the Chapter Lead that the SOW's version numbers are superseded by the network's current protocol, and
   that Deliverable 1 keeps its scope (upgrade toolchain, rebuild, retest, redeploy).
