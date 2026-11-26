# Fondealo Admin

Internal back-office application for KYB review. Run it locally from the
repository root:

```bash
pnpm install
pnpm --filter @fondealo/admin dev
```

The admin workflow is not yet enabled for operational decisions in
production. `capabilities()` in `src/lib/env.ts` says what each environment
really does, and the UI copy follows it.

## Recording KYB decisions

By default the decision panel runs in practice mode: nothing is saved. To
record decisions (`KybDecision` plus a `kyb.decision.recorded` staff audit
event), all of these must hold:

- `ADMIN_KYB_DECISIONS=record` and `ADMIN_KYB_DATA_SOURCE=database`;
- and either an isolated database (`ADMIN_AUTH_ENV` is `isolated-development`
  or `isolated-neon-qa`, not on Vercel), or Vercel Production under the
  production policy with the pinned database and the `fondealo_admin` role
  (ADR-0017). A Vercel Preview never records.

Every write first checks, in PostgreSQL, that the role holds the grants it
needs; without them the panel says so and nothing is written. Production
grants and steps: `docs/ops/admin-kyb-decisions-production.md`.

Decisions are append-only and checked twice: by `validateDecision` on the
server and by PostgreSQL (maker-checker by human, single-operator mode only on
`sandbox` submissions). In the same transaction the writer projects the case
onto `KybSubmission` (`status`, `reviewedAt` and, for an enforced approval,
`provider = manual-review`), so the business sees the new state and the
reasons in the web app. The internal note stays in the staff audit trail. No
Passport is issued yet.

## Experimental evidence acquisition

`src/lib/evidence` contains a server-only x402 adapter for a fixed synthetic
Peru registry subject. It has a bounded Testnet spend policy, verifies signed
provider responses, and records acquisition metadata without persisting raw
provider payloads. It is not called from an admin route or UI action.

The buyer is disabled unless `NODE_ENV=development`,
`ENABLE_LOCAL_X402_EVIDENCE=true`, and all server-only provider, recipient, and
Testnet signer settings are configured. Never expose the signer secret to a
browser or commit runtime secrets. The additive database migration is not
applied; use only an isolated Development database after review.
