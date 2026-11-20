# ADR-0013 — Business profiles, readiness dimensions and dimension credentials

- **Status:** proposed
- **Date:** 2026-11-20
- **Extends:** [ADR-0005](0005-reputation-onchain-vs-offchain.md), [ADR-0008](0008-credit-score-engine.md), [ADR-0009](0009-non-transferable-business-passport.md), [ADR-0010](0010-kyb-evidence-boundary.md)

## Context

Conversations with business owners, founders and accountants changed what the Business Passport
has to deliver. A business that goes through Fondealo should come out with:

1. a structured business profile;
2. a diagnosis of where it stands today;
3. verifiable documentary evidence;
4. a list of open gaps;
5. a roadmap to improve its readiness.

The product draft organises this into six areas: Business Identity, Tax Compliance, Financial
Health, Documentation, Business Risk and Growth Readiness.

The Passport we have today does not measure readiness. On-chain it holds KYB status plus a
repayment-driven score (`credit_score::on_repayment` / `on_default`). A formal MYPE with an
active RUC, filings up to date and steady electronic invoicing shows an empty Passport until it
repays a Fondealo loan. A startup that never borrows sits in band E forever. That is a
cold-start problem for the first case and a wrong signal for the second.

Field interviews surfaced a second gap: **a traditional business (MYPE) and a startup are judged
on different questions.**

| | Business (MYPE) | Startup |
| --- | --- | --- |
| Evaluator's question | Can it repay? | Can it grow a lot? |
| What counts | Track record, cash flow, compliance, collateral | Traction, team, market, product |
| Financial health | Margin, liquidity, stable sales, SBS debt | MRR, MoM growth, burn, runway, CAC/LTV |
| Compliance | Tax regime (NRUS/RER/RMT/General), SUNAT *activo* and *habido*, no coercive debt | Corporate structure, cap table, IP, founder agreements |
| Typical risk | Client concentration, informality, leverage | Founder dependency, unvalidated market, regulation |
| Capital it seeks | Credit, factoring, working capital, supplier terms | Equity, SAFE, grants (ProInnóvate), accelerators |
| Red flag | Losses | No growth (losses are expected) |

One score and one set of indicators cannot serve both.

Finally, Web3 has to do real work in this design. The contract already supports issuer-attested,
expiring, revocable credentials (`add_credential`, `is_credential_valid`), but today they are
barely used and nothing on-chain consumes them.

## Decision

### 1. Business profile is a first-class attribute

- Every business is assessed under exactly one **profile**: `mype`, `startup`, or `growth_sme`
  (an established business that is scaling and may seek both debt and equity).
- The profile is **derived from evidence and a short intake** (recurring revenue? seeking debt or
  equity? technology-driven scaling?), not from a self-selected label alone. Fondealo staff can
  confirm or override it in the admin console (ADR-0011).
- Changing profile starts a new assessment. Credentials already issued stay valid; the diagnosis
  and the gap list are recomputed.
- The profile lives off-chain. It is not credit data and is not needed by on-chain verifiers.

### 2. Five readiness dimensions, one evidence layer, derived outputs

The six areas of the product draft are reorganised so that inputs and outputs are not mixed:

- **Dimensions (inputs, scored per profile):**
  1. **Identidad empresarial** — legal existence, constitution, representatives, beneficial owners.
  2. **Cumplimiento** — tax standing for a MYPE; corporate and legal hygiene for a startup.
  3. **Salud financiera** — capacity to pay (MYPE) or runway and unit economics (startup).
  4. **Operación / Tracción** — clients and invoicing (MYPE); metrics, product and team (startup).
  5. **Preparación para crecer** — readiness for credit, investment, partnerships, expansion.
- **Evidence layer (cross-cutting):** the draft's *Documentation* area becomes the evidence that
  backs every dimension, not a dimension of its own. Each data point carries a **provenance
  level**, from weakest to strongest:
  1. `declared` — stated by the business;
  2. `document` — supporting document uploaded;
  3. `source_verified` — checked against the source (SUNAT, electronic invoices, registries);
  4. `third_party_attested` — attested by an independent professional (e.g. an accountant);
  5. `onchain_behavior` — observed in Fondealo payment and repayment flows.
- **Outputs (computed, never entered by the business):**
  - **Riesgo** — the draft's *Business Risk* area, derived from the dimensions.
  - **Brechas** — evidence the profile requires minus evidence present.
  - **Hoja de ruta** — gaps ordered by what they unlock ("two items away from factoring").

Dimension names and copy are written in Spanish (es-PE), which is what users see.

### 3. Scoring is per profile and off-chain

- Each profile has its own indicators and weights per dimension, published as a **versioned
  methodology** (`readiness-v1-mype`, `readiness-v1-startup`, …).
- The diagnosis is computed off-chain. Only a hash of the result plus the methodology version
  is anchored on-chain, so a verifier can tell which rules produced it.
- The existing `credit_score` stays what it is: a **repayment reputation** for profiles that
  borrow. It is not shown as the headline number for a startup, and a startup is never placed
  in a risk band just for not having loans.

### 4. Dimension credentials are the on-chain unit of trust

Web3 carries the facts that third parties need to rely on without asking Fondealo:

- **Milestones become credentials.** When a dimension reaches a defined threshold with enough
  provenance, the issuer attaches a credential (`kind: Symbol`, evidence `data_hash`,
  `expires_at`). Initial kinds for the MYPE profile:

  | Kind | Meaning | Suggested validity |
  | --- | --- | --- |
  | `id_ok` | Legal identity and representatives verified | 12 months |
  | `ruc_ok` | RUC *activo* and *habido* | 1 month |
  | `tax_ok` | Monthly filings current, no coercive debt | 1 month |
  | `fin_stmt` | Financial statements for the last fiscal year | 12 months |
  | `sales_ok` | Electronic-invoice sales verified for the trailing period | 3 months |

  Startup kinds (`cap_table`, `traction`, `team`, …) are defined when that profile ships.
- **Expiry keeps the Passport current.** Tax credentials follow the monthly filing cycle;
  financial statements, the fiscal year. An expired credential reappears as a gap.
- **Contracts gate on credentials, not just on the score.** `loan_escrow` (and future
  products) check `is_credential_valid` for the credentials a product requires — for example,
  `tax_ok` above a loan-size threshold. This is the point where the Passport stops being a
  display and becomes infrastructure for payments and credit.
- **Payment flows feed evidence.** Collections and payments that settle through Fondealo on
  Stellar count as `onchain_behavior` evidence for *Salud financiera* and *Operación*.

### 5. Accountants as credential issuers (multi-issuer)

- A registered accountant (*contador colegiado*) can attest financial-statement and tax
  credentials **with their own key**, so trust does not depend on Fondealo alone.
- This requires a contract change: today `Credential.issuer` is always the single contract
  issuer. The contract gains an **issuer registry** (admin-managed allow-list of attestor
  addresses, each scoped to the credential kinds it may issue). `add_credential` records the
  actual attestor; `revoke_credential` is allowed to that attestor and to the platform issuer.
- Verifiers can read who attested a credential and decide whom to trust.

### 6. What stays off-chain

Documents, RUC, amounts, financial figures, the profile, the full diagnosis, gaps and the
roadmap stay off-chain (ADR-0010). On-chain holds only hashes, status, attestor, methodology
version and expiry. A financier reads the underlying evidence only with the business's explicit
consent, in line with Ley 29733 (personal data protection).

## Consequences

- A formal MYPE gets a useful Passport on day one, before any loan: its credentials and
  readiness are visible and checkable.
- Startups are not punished by a credit model they don't fit.
- The gap list and roadmap fall out of the model (required minus present evidence), so the five
  outcomes share one data structure instead of five features.
- Products declare their requirements as a list of credential kinds, which makes eligibility
  explainable ("you need `tax_ok`").
- `MAX_CREDENTIALS = 16` per Passport is enough for one profile's kinds plus renewals, but
  kind naming must stay disciplined.
- The multi-issuer change touches the contract, its auth table in ADR-0009, the SDK and the
  admin console, and needs a redeploy.
- Accountants who attest take on professional responsibility; we need clear terms on what an
  attestation covers.

## Alternatives considered

- **One score for every business:** simplest UI, but it either over-weights repayment (bad for
  startups) or dilutes it (bad for lenders).
- **Keep six dimensions as drafted:** mixes inputs (documents) with outputs (risk), which hides
  why a document matters and lets a business "fill in" its risk.
- **Put the diagnosis on-chain:** public, expensive and impossible to correct when the
  methodology changes; the hash plus methodology version gives the same verifiability.
- **Fondealo as the only issuer:** keeps the contract unchanged, but makes the Passport only as
  credible as Fondealo and wastes accountants as a trust and distribution channel.

## Open questions (to validate in the field)

- What would make an accountant willing to sign an attestation: a paid service, or a liability
  they avoid?
- Which three credentials would a lender accept to approve a MYPE loan with no extra paperwork?
  Those are the first to build.
- Do the startups we talk to seek debt or equity? If equity, the reader is an investor and the
  startup roadmap changes.
- How much time will an owner give the initial diagnosis before seeing a result?

## Follow-ups

1. Off-chain model: `profile`, dimension scores, evidence items with provenance, gaps, roadmap.
2. Methodology `readiness-v1-mype` with indicators, weights and credential thresholds.
3. Contract: issuer registry with per-kind scopes; update the ADR-0009 auth table.
4. `loan_escrow`: per-product required credential kinds checked via `is_credential_valid`.
5. UI: dimensions in Spanish, provenance labels per data point, gap list and roadmap.
6. Startup profile and its credential kinds, after the MYPE profile is in use.
