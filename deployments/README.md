# Testnet deployments

The one place that says which contracts are current. Stellar **Testnet** only: no real value, and Testnet is reset periodically, so every id here is temporary. Anything not listed under *Current* is not Fondealo's deployment.

## Current

Deployed to Stellar Testnet on 2026-12-24 from commit `60f18d2` (branch `chore/protocol-30`) with `scripts/deploy_testnet.sh`, after the Protocol 30 toolchain upgrade (`soroban-sdk` 30.1.0, `stellar-cli` 30.1.0). The contract source did not change and the functions, events and error codes are the same as before ([interfaces before and after](../docs/upgrade-baseline/)). Use only these ids in Vercel (`NEXT_PUBLIC_PASSPORT_CONTRACT_ID`, `NEXT_PUBLIC_SCORE_CONTRACT_ID`, `NEXT_PUBLIC_ESCROW_CONTRACT_ID`, and the admin's `ISSUANCE_CONTRACT_ID`), in demos and in grant forms.

| Name | Contract | Id | Wasm hash |
| --- | --- | --- | --- |
| PASSPORT | `business_passport` | `CD3CX3AA2F3LYPUI6H5EG5VCGJ7VQ3YEGWCYRLGP526DHSGTO6PXEXYV` | `4a7b8a0e191c576a08fd2c046da49ee100ffb0b251b4d05db6a0f986b514b001` |
| REPUTATION | `credit_score` crate (the Reputation Engine) | `CDZVGWY6V5WH5SJBPDHNVDOLMZUTY6HMALNXWVC2HBQJCN46DFGSDMNT` | `7d1a44bfcda9641d2dad05218e8dde0b687ce91f2582d2f27d2412b590f8ad08` |
| ESCROW | `loan_escrow` | `CBISZ3M46ZVPXUBIXW5VSOX2IIFNFWB5SMNJPLBPGN5BAR253DL23VQS` | `4e68795ea26e99393fd0ef3026f184260a3d42804420ce2ecedbdc8771717d75` |

Escrowed token: Circle's Testnet USDC, Stellar Asset Contract `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` (issuer `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`).

Roles (four different accounts; the secrets live only in the owner's stellar-cli keystore):

| Role | Keystore identity | Account |
| --- | --- | --- |
| admin (pays for deployment, rotates roles) | `fondealo-admin` | `GD3E2HEMKTQ2N4KEVG6ZNVV2NC5YOWZTVAMGJXZJKA3TTMJ47CJHSRQT` |
| issuer (issues Passports and credentials) | `fondealo-issuer` | `GDKXQFREA76LXIH7Y2SLDTZCG65GD5QMWQQASYSZHGHDKLRESG6TY4ZG` |
| keeper (defaults overdue loans, unwinds ineligible ones) | `fondealo-keeper` | `GCAEGXX7ETCXRTRCJQEWQV6TFCGMYIEHZFIKJSV6CPYSZCIKX3DNI6V3` |
| authorizer (authorizes financing in the escrow) | `fondealo-authorizer-v2` | `GB55RBNL6AEZDAAH6F73U7XEC35XYYWBTCKLGZQYAEMSFV7Z3R2GDE5A` |

**Verified.** The deploy script ran `scripts/verify_testnet.sh` (stellar-cli 30.1.0, Windows) and all 19 checks passed: every role and wiring address, the authorizer, the pause flag, role separation, and the on-chain Wasm hashes above. The contract interfaces on-chain include `issue_with_credential` (Passport), `on_repayment_for_loan` and `was_loan_reported` (Reputation), and `get_reputation` and `retry_reputation` (Escrow).

**What this proves, and what it does not.** It proves the current contracts are on Testnet, set up by their constructors, wired together, with four separate roles. Issuance works on this deployment: a **synthetic QA** Passport (n.º 1, account `GD6STGFYAX3BJAMA2XMOVZTURPQHMFRKBPXEGFMHTYVT4LQN7YPOPIRS`, no real company and no real KYB review) was issued with its KYB credential on 2026-12-25 (UTC) in [one transaction](https://stellar.expert/explorer/testnet/tx/ca9897e40073c1ddb645aa908ec08e5370e10576bb77ffa06eb2815132f34690), built with the admin issuance code and signed by the issuer from the owner's keystore, not by the admin issuance worker or its signing service. The commitments are hashes of labelled QA strings; the credential expires on 2027-03-25 (UTC), and `is_credential_valid` returned `true`. A loan cycle on Testnet is still unproven. Keep claims to what is deployed and verified.

Commit `deployments/testnet.json` (roles, token, Wasm hashes, Git commit, CLI version) next to this file; it is written by the deploy script.

The Wasm hash depends on the machine that builds. Builds on Linux of the same commit give different hashes; compare against the chain, not across machines.

## Deprecated test deployments

Do not use, do not reference. Kept only so nobody mistakes them for current. The 2026-12-04 stack runs the same contract source built with `soroban-sdk` 27. The two 2026-11-04 and hardened 2026-10-23 stacks predate the current contracts (see their notes). The two older 2026-10-23 runs were deployed with the earlier, pre-hardening script from `feat/landing-v2-base`, by the single deployer account `GBAAVPU7R7C7HGES4JK35I2POTABHG4TSS2DSZNXFB5NV33V2P2TRTOZ`, which also acted as keeper. They have a public `init`, no eligibility check in the escrow, no cancel, no pause and no role separation.

| Deployed | PASSPORT | REPUTATION | ESCROW | Notes |
| --- | --- | --- | --- | --- |
| 2026-12-04, Trust v2 (was *Current*) | `CDNOZY7IWDB4TLH7AKXQGVRLKZYW5EABFRSKZ5ASZM5ERSJQEWS7BTMC` | `CBBJMZGC7APZHXQVDLRJG7F6KUFOC3YO7CKSZ43KTL5UJXD4GCAPZ4XT` | `CCZOPJBPVCDNDCX6WYK2VJ6RSZNENGVWTUERS2FILS6VCTSXUTC7FJ2R` | From `77e8601`, verified on-chain. Superseded on 2026-12-24 by the Protocol 30 rebuild. Holds the synthetic QA Passport n.º 1 ([issuance transaction](https://stellar.expert/explorer/testnet/tx/34715138f43fb757c7bb264a46bf532a8d2a9b6b227e61ff24ae7b37a70b7c5d)). |
| 2026-11-04, Trust v2 validation | `CC5CVPZYGX76Y47CMGCD5CYUDB4DF7ZPRSGFBKZQLHGIMUATQWJGX5OE` | `CCVN4NAELHU7UTOEEANZ4XFOLLDIH5W3ZELNEN22DXY2X3OOCO44TM7R` | `CCN5BIBVS5TXYTETH3PGOASPK6CPXK6BPQRUX7B3C7TNRGEYRLMXKB6O` | Isolated validation stack from `43ad42a` (`deployments/testnet-trust-v2-validation.json`). Its Reputation and Escrow predate PR #31. Holds one QA Passport whose KYB credential expired on 2026-11-11. Superseded on 2026-12-04. |
| 2026-10-23, hardened (was *Current*) | `CCUTBEZ325I4WDCS5UJO23Z5Z2JVFSR3E5HPGJRTV2R3NGBWA54MJ6LN` | `CBHXDATTXZ35HTWCWPLSKKCA5BMLF4KCYOBFHOJBKPZBDO6WR3JJDTN3` | `CB62PDPQQSU6QEOANOXJLN2642LECNJPAXB3E6TQDIO5QXUEKFKLJITY` | Hardened contracts from `57c99de`, verified on-chain. Superseded on 2026-12-04: it has no `issue_with_credential` and no escrow authorizer, so the admin issuance pipeline cannot run against it. |
| 2026-10-23, second run | `CDT5FU7BD7GJD4736CDP2AZQU2UT7ZGVZFNM3VJC3MKYL64XDB5ZHVNC` | `CDJS4NHO2REPNLHGIF4BBM54OBAOEPBQQNYNX3KXWVVPK6ORKLX3LUUX` | `CCAEHBJRX5OYCVRAEKWIGWSZC3JGEZRXAMH45OEYO7I7WFZBIZJEU3OC` | Briefly declared current. Wiring was confirmed on-chain by the owner. Superseded by the hardened 2026-10-23 deployment. |
| 2026-10-23, first run | `CCOKNKSGIZBERI2BLJOQFG3YMBKRIWFKHBJAZQT5TA2XCSWHPBT4DPC7` | `CAQF4APKNA7HTWVB4U5RKUCKHQSZGDBKZ3B7ACJ2HWJGUAMIMCMDIEZS` | `CD6JIJKTQMR7CEVPJ2H7RZONLNUL232JVMNTN5ZIZIU6T4AJJT77NN6X` | Wiring confirmed on-chain by the owner. |

## Rules

- Exactly one deployment is *Current*. Never edit a deployed contract's row to point at new ids.
- To redeploy, move the *Current* rows to *Deprecated* (with the date and why) and add the new ones, in the same commit as the new `testnet.json`.
- Anything that reads contract ids takes them from the *Current* table or from `testnet.json`, never from memory or chat.
- A capability may be labelled **Testnet** only with on-chain evidence for it: `verify_testnet.sh` passing against the current ids for what the deployment is, and a dated Testnet run for any behaviour ([operating model](../docs/operating-model.md)).
- After a Testnet reset all ids stop existing. Deploy again and update this file.

Runbook: [`docs/testnet-deployment.md`](../docs/testnet-deployment.md).
