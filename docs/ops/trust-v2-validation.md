# Trust v2 validation runbook

This is an isolated Testnet validation stack. Do not point the live app at these IDs or retire v1 until the migration checks in ADR-0013 pass.

## Build and local QA

```bash
cargo fmt --manifest-path packages/soroban/Cargo.toml --all -- --check
cargo test --manifest-path packages/soroban/Cargo.toml
stellar contract build --manifest-path packages/soroban/Cargo.toml --out-dir packages/soroban/target/stellar-build
pnpm --filter @fondealo/database test
pnpm --filter @fondealo/admin test
pnpm --filter @fondealo/web test
pnpm --filter @fondealo/admin typecheck
pnpm --filter @fondealo/web typecheck
pnpm --filter @fondealo/sdk typecheck
```

The database tests apply every versioned migration to an embedded disposable PostgreSQL instance. They do not touch a configured database. Review the migration before applying it to a shared Testnet or production database.

## Validation deployment

The deploy script reads existing `fondealo-admin`, `fondealo-issuer`, `fondealo-keeper` and dedicated `fondealo-authorizer-v2` Stellar CLI identities. It reuses the test asset from `deployments/testnet.json`, deploys three new contracts, writes `deployments/testnet-trust-v2-validation.json`, and runs read-only verification. It never changes `deployments/testnet.json` or app environment files.

```bash
bash scripts/deploy_trust_v2_validation_testnet.sh
bash scripts/verify_testnet.sh deployments/testnet-trust-v2-validation.json
```

If deployment fails after the first contract, inspect `deployments/testnet-trust-v2-partial.json` and the CLI aliases before retrying. The script refuses a second run when the full manifest exists.

## Issuance worker configuration

The internal `POST /api/internal/passport-issuance` endpoint requires:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL`, `DATABASE_URL_UNPOOLED` | PostgreSQL runtime and direct migration connection. |
| `ISSUANCE_CRON_TOKEN` | Long random bearer token for an external scheduler. |
| `ISSUANCE_CONTRACT_ID` | Business Passport v2 contract ID. |
| `ISSUANCE_RPC_URL` | HTTPS Soroban RPC for the same network. |
| `ISSUANCE_NETWORK_PASSPHRASE` | Exact Stellar network passphrase. |
| `ISSUANCE_ISSUER_ADDRESS` | Public issuer wallet address; the worker checks the contract role. |
| `ISSUANCE_SIGNER_URL`, `ISSUANCE_SIGNER_TOKEN` | HTTPS signing service and its access token. The service signs only the transaction hash and must enforce its own role and network policy. |
| `ENABLE_PUBLIC_ISSUANCE` | Must be `true` in addition to the other settings to allow a public-network passphrase. Do not set during Testnet validation. |

The signer service returns `{ "signatureHex": "..." }` after receiving `{ "hashHex", "expectedAddress", "networkPassphrase" }`. It must hold the issuer key in a managed signing environment. The application verifies the returned signature against the on-chain issuer address before persisting a signed envelope. Do not place a secret seed in an environment variable of the Next.js app or in PostgreSQL.

Schedule the endpoint frequently enough for the 60-second transaction timeout and 5-minute worker lease. Alert on rows in `Failed` or `ManualReview`, retry counts, absent scheduler ticks, RPC errors, signer errors and TTL below the maintenance threshold. A separate keeper operation must call `loan_escrow.maintain_opportunity` before any authorization, nonce or loan key archives.

## Release gate

The back-office currently cannot persist authenticated staff decisions, and the web financing path is still a PostgreSQL ledger flow. The issuer signing service, scheduler, keeper maintenance and wallet-signed opportunity creation are also unconfigured. These must be completed and exercised end-to-end on Testnet before enabling automatic issuance or describing financing as on-chain.
