#!/usr/bin/env bash
# Separate, validation-only v2 stack. Preserves deployments/testnet.json and v1 roles.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WASM="$ROOT/packages/soroban/target/stellar-build"
MANIFEST="$ROOT/deployments/testnet-trust-v2-validation.json"
BASE="$ROOT/deployments/testnet.json"
[[ ! -e "$MANIFEST" ]] || { echo "validation manifest already exists; refusing a second deployment" >&2; exit 1; }
[[ -s "$BASE" ]] || { echo "committed v1 Testnet manifest is required" >&2; exit 1; }
for name in business_passport credit_score loan_escrow; do
  [[ -s "$WASM/$name.wasm" ]] || { echo "build $name.wasm first with stellar contract build" >&2; exit 1; }
done

ADMIN="$(stellar keys address fondealo-admin)"
ISSUER="$(stellar keys address fondealo-issuer)"
KEEPER="$(stellar keys address fondealo-keeper)"
AUTHORIZER="$(stellar keys address fondealo-authorizer-v2)"
[[ "$ADMIN" != "$ISSUER" && "$ADMIN" != "$KEEPER" && "$ADMIN" != "$AUTHORIZER" && "$ISSUER" != "$AUTHORIZER" && "$KEEPER" != "$AUTHORIZER" ]] || { echo "roles must be distinct" >&2; exit 1; }
TOKEN="$(node -e 'const m=require(process.argv[1]); if(m.network!=="testnet") process.exit(1); console.log(m.token.contractId)' "$BASE")"
NETWORK=(--network testnet)
sha() { sha256sum "$1" | cut -d' ' -f1; }
PASSPORT_ID=""
SCORE_ID=""
ESCROW_ID=""
on_exit() {
  local code="$1"
  if [ "$code" -ne 0 ] && [ -n "$PASSPORT_ID" ]; then
    PARTIAL="$ROOT/deployments/testnet-trust-v2-partial.json"
    PASSPORT_ID="$PASSPORT_ID" SCORE_ID="$SCORE_ID" ESCROW_ID="$ESCROW_ID" PARTIAL="$PARTIAL" node - <<'NODE' || true
const fs = require('fs');
const e = process.env;
try { fs.writeFileSync(e.PARTIAL, JSON.stringify({ network: 'testnet', note: 'Partial validation deployment; inspect before retrying.', passportId: e.PASSPORT_ID, scoreId: e.SCORE_ID, escrowId: e.ESCROW_ID }, null, 2) + '\n', { flag: 'wx' }); }
catch { /* Preserve an existing recovery file. */ }
NODE
    echo "Partial deployment recorded in $PARTIAL; inspect it before retrying" >&2
  fi
}
trap 'on_exit $?' EXIT

echo "Deploying isolated v2 Business Passport, Credit Score and Loan Escrow to Testnet"
PASSPORT_ID="$(stellar contract deploy --wasm "$WASM/business_passport.wasm" --source fondealo-admin "${NETWORK[@]}" --alias fondealo-passport-v2-validation -- --admin "$ADMIN" --issuer "$ISSUER")"
SCORE_ID="$(stellar contract deploy --wasm "$WASM/credit_score.wasm" --source fondealo-admin "${NETWORK[@]}" --alias fondealo-score-v2-validation -- --admin "$ADMIN" --passport "$PASSPORT_ID")"
ESCROW_ID="$(stellar contract deploy --wasm "$WASM/loan_escrow.wasm" --source fondealo-admin "${NETWORK[@]}" --alias fondealo-escrow-v2-validation -- --admin "$ADMIN" --passport "$PASSPORT_ID" --score "$SCORE_ID" --token "$TOKEN" --keeper "$KEEPER" --authorizer "$AUTHORIZER")"

stellar contract invoke --id "$PASSPORT_ID" --source fondealo-admin "${NETWORK[@]}" -- set_reputation_manager --new_manager "$SCORE_ID" >/dev/null
stellar contract invoke --id "$SCORE_ID" --source fondealo-admin "${NETWORK[@]}" -- set_reporter --new_reporter "$ESCROW_ID" >/dev/null

COMMIT="$(git -C "$ROOT" rev-parse HEAD)"
DEPLOYED_AT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
ADMIN="$ADMIN" ISSUER="$ISSUER" KEEPER="$KEEPER" AUTHORIZER="$AUTHORIZER" TOKEN="$TOKEN" \
  PASSPORT_ID="$PASSPORT_ID" SCORE_ID="$SCORE_ID" ESCROW_ID="$ESCROW_ID" \
  PASSPORT_SHA="$(sha "$WASM/business_passport.wasm")" SCORE_SHA="$(sha "$WASM/credit_score.wasm")" ESCROW_SHA="$(sha "$WASM/loan_escrow.wasm")" \
  COMMIT="$COMMIT" DEPLOYED_AT="$DEPLOYED_AT" MANIFEST="$MANIFEST" node - <<'NODE'
const fs = require('fs');
const e = process.env;
const m = {
  schema: 3, abi: 2, network: 'testnet',
  note: 'Isolated v2 validation only; v1 deployment and app configuration are unchanged.',
  networkPassphrase: 'Test SDF Network ; September 2015', deployedAt: e.DEPLOYED_AT, gitCommit: e.COMMIT,
  roles: { admin: e.ADMIN, issuer: e.ISSUER, keeper: e.KEEPER, authorizer: e.AUTHORIZER },
  token: { contractId: e.TOKEN, description: 'Existing Testnet-only asset' },
  contracts: {
    businessPassport: { id: e.PASSPORT_ID, wasmHash: e.PASSPORT_SHA },
    reputation: { id: e.SCORE_ID, wasmHash: e.SCORE_SHA },
    loanEscrow: { id: e.ESCROW_ID, wasmHash: e.ESCROW_SHA },
  },
  wiring: { 'business_passport.reputation_manager': e.SCORE_ID, 'credit_score.reporter': e.ESCROW_ID },
};
fs.writeFileSync(e.MANIFEST, JSON.stringify(m, null, 2) + '\n', { flag: 'wx' });
NODE
echo "Validation deployment: $MANIFEST"
trap - EXIT
"$ROOT/scripts/verify_testnet.sh" "$MANIFEST"
