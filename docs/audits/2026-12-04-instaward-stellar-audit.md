# Instaward sprint — Stellar audit

- **Date:** 2026-12-04
- **Scope:** the Stellar layer only: Soroban contracts, Testnet deployments, SDK, on-chain issuance (admin) and on-chain reads (web).
- **Branch:** `feat/instaward-stellar`, cut from `main` at `753d16e`.

The SCF Instaward is a sprint of about 30 days, judged against deliverables agreed in advance with the Chapter Lead ([SCF handbook](https://stellar.gitbook.io/scf-handbook/scf-awards/instawards)). The agreed list is not in this repository, so this audit checks what a reviewer can verify on Stellar today.

## What was checked, and the result

| Check | Result | Evidence |
| --- | --- | --- |
| Contract tests (`cargo test`, `packages/soroban`) | Pass, 83 tests | Run on 2026-12-04 |
| SDK, types, admin and web: typecheck, lint and tests | Pass, 16 of 16 turbo tasks | Run on 2026-12-04 |
| v1 deployment (`deployments/testnet.json`, *Current*) | Pass, 17 checks | `scripts/verify_testnet.sh`, run on 2026-12-04 |
| v2 validation deployment (`deployments/testnet-trust-v2-validation.json`) | Pass, 19 checks | `scripts/verify_testnet.sh`, run on 2026-12-04 |
| A Passport with a KYB credential on Testnet | One QA Passport (n.º 1) on v2. **Its KYB credential expired on 2026-11-11.** | `get_credential` on `CC5CVPZY…` |

## Gaps found

1. **The contracts on `main` are not deployed anywhere.**
   - v1 (*Current*, deployed from `57c99de`) does not have `issue_with_credential`. The admin issuance worker (`apps/admin/src/lib/issuance/worker.ts`) calls it, so issuance fails against the *Current* ids.
   - v2 (deployed from `43ad42a`) has `issue_with_credential`. Its `credit_score` and `loan_escrow` predate PR #31, so the indexer's `get_reputation`, `retry_reputation` and `was_loan_reported` do not exist on-chain.
   - The deploy script itself could not deploy `main`: it did not pass the escrow's `authorizer`. Fixed in `77e8601`.
   - **Done on 2026-12-04:** `main`'s contracts are deployed as the new *Current* (`CDNOZY7…` Passport, `CBBJMZGC…` Reputation, `CCZOPJBP…` Escrow) and verified on-chain, 19 checks. See [`deployments/README.md`](../../deployments/README.md).
   - **Still to do (owner):** set the new ids in Vercel (`NEXT_PUBLIC_PASSPORT_CONTRACT_ID`, `NEXT_PUBLIC_SCORE_CONTRACT_ID`, `NEXT_PUBLIC_ESCROW_CONTRACT_ID`, and the admin's `ISSUANCE_CONTRACT_ID`) and in `apps/web/.env.local`, then redeploy the apps.
2. **The local web environment points at a deprecated contract.** `apps/web/.env.local` sets `NEXT_PUBLIC_PASSPORT_CONTRACT_ID=CDT5FU…`, which `deployments/README.md` lists under *Deprecated*. The Vercel values were not checked: the Vercel connection needs authorizing.
3. **No live, valid credential to demo.** The only on-chain KYB credential has expired. After the redeploy, run one KYB approval through the admin console so the issuance worker signs a fresh credential.
4. **Nothing let a third party check a Passport.** The web read the Passport from the chain but did not read the credential, and offered no way for a lender to verify a company. *Fixed in this branch* (next section).
5. **Out of scope for this sprint:** ADR-0013's dimension credentials (`ruc_ok`, `tax_ok`, …), the multi-issuer registry for accountants, and `loan_escrow` gating on credentials. They need contract changes and a new audit cycle.
6. **Unchanged working-tree file.** `deployments/testnet.json` has an uncommitted local edit that rewrites it to the old, deprecated schema-1 deployment. It was left uncommitted, and it should be discarded.

## Shipped in this branch

- **SDK:** `PassportClient.readCredential()`, `normalizeCredential()`, `isAccountAddress()`, and a `./config` export.
- **Types:** `OnchainCredential`, `CredentialStatus` and `credentialState()`. `credentialState()` follows the same rule as the contract's `is_credential_valid`, and also distinguishes expired, revoked and suspended.
- **Public page `/verificar` and `/verificar/[cuenta]`:**
  - It reads the Passport and its KYB credential straight from the contract, and never falls back to the database or demo data.
  - It shows the credential's status, issuer, dates and evidence commitment, plus the contract id and Stellar Expert links.
  - It needs no login. Result pages are `noindex`.
  - Its copy is explicit that a credential is not a credit approval and that Testnet moves no real money.
- **Business Passport page:**
  - It shows the KYB credential as the contract reports it, with a link to the public verification to share.
  - Its new copy has English entries.
- **Tests:**
  - The credential state rule, in types.
  - The credential decoder, with a real Testnet struct, in web.
- **Browser check (2026-12-04):** the page ran against v2 on Testnet. The expired, no-Passport and invalid-address states rendered, and the GET form redirected. No horizontal scroll at 375 px.

## Vercel and demo state (2026-12-04)

- Web project `fondealo`: production `NEXT_PUBLIC_PASSPORT/SCORE/ESCROW_CONTRACT_ID` now point at the new deployment. The same variables, plus network and USDC SAC, were added for Preview. Production picks them up on its next deployment.
- Admin project `fondealo-admin-preview`: the Preview `INDEXER_*_CONTRACT_ID` and `INDEXER_START_LEDGER` (6076628) point at the new deployment. If the indexer keeps a cursor in the database from the old contracts, reset it before the next run.
- **Not configured, by design:** the admin issuance worker (`ISSUANCE_*`). It needs an external signing service that holds the issuer key (`docs/ops/trust-v2-validation.md`), and that service does not exist yet. Until then, Passports are issued from the issuer's keystore with the Stellar CLI.
- Demo Passport: the synthetic QA account `GD6STGFYAX3BJAMA2XMOVZTURPQHMFRKBPXEGFMHTYVT4LQN7YPOPIRS` has a valid KYB credential until 2027-03-04. `/verificar/<that account>` shows it as *Vigente*. Present it as test data.

## Demo script (after the Vercel variables are updated)

1. In admin, approve a business's KYB. The issuance worker calls `issue_with_credential`.
2. Open `/business/passport` as that business. The card says *Credencial KYB vigente en Stellar*.
3. Open `/verificar/<cuenta>` in a private window. A lender sees the credential with no account.
4. Check the same contract call on Stellar Expert, or with `stellar contract invoke … -- is_credential_valid`.
