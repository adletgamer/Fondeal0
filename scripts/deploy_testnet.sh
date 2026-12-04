#!/usr/bin/env bash
#
# Deploy Fondealo's three Soroban contracts to Stellar **Testnet**, wire them,
# verify the result on-chain and write a public manifest.
#
#   business_passport  constructor(admin, issuer)
#   credit_score       constructor(admin, passport)
#   loan_escrow        constructor(admin, passport, score, token, keeper, authorizer)
#   then (admin):      passport.set_reputation_manager(score)
#                      score.set_reporter(escrow)
#
# Constructors run in the same transaction as each deployment, so no one can
# initialize a contract first. Until the two wiring calls land, nobody can
# apply reputation or report a loan outcome: the roles are unset, not open.
#
# Prerequisites: Rust (rust-toolchain.toml pins it, with the wasm32v1-none
# target), stellar-cli 28.x, node 22, and network access to Stellar Testnet.
#
# Identities live in the stellar-cli keystore under these names:
#   fondealo-admin   rotates roles, wires contracts, pays for deployment, and
#                    issues the Testnet-only FTUSD test asset
#   fondealo-issuer  issues Passports and credentials (the app server's key)
#   fondealo-keeper  defaults overdue loans, unwinds ineligible ones
#   fondealo-authorizer
#                    authorizes financing (escrow); override the identity name
#                    with AUTHORIZER_IDENTITY
# Each is taken, in order, from ADMIN_SECRET_KEY / ISSUER_SECRET_KEY /
# KEEPER_SECRET_KEY / AUTHORIZER_SECRET_KEY (CI), from an identity that already exists, or generated
# when GENERATE_KEYS=1 (local runs only). Secrets are never printed.
#
# Usage:
#   scripts/deploy_testnet.sh                 full deployment
#   scripts/deploy_testnet.sh --wallets-only  only create (if missing) and
#       fund the four dedicated Testnet wallets, print their public
#       addresses, and stop. Nothing is deployed. Implies GENERATE_KEYS=1.
#
# Optional:
#   TOKEN_SAC_ADDRESS=C...  escrow this Stellar Asset Contract instead of FTUSD
#                           (USDC_SAC_ADDRESS is accepted as an alias). Get a classic
#                           asset's SAC with: stellar contract id asset --asset CODE:ISSUER
#   WRITE_ENV_LOCAL=1       also upsert the ids into apps/web/.env.local
#   STELLAR_DEPLOY_NETWORK=local
#                           rehearse against a local network instead
#                           (`stellar container start local`); writes
#                           deployments/local.json, which is gitignored
#
# Output: deployments/<network>.json (public data only), then scripts/verify_testnet.sh.
set -euo pipefail

WALLETS_ONLY=0
for arg in "$@"; do
  case "$arg" in
    --wallets-only) WALLETS_ONLY=1; GENERATE_KEYS=1 ;;
    -h | --help) sed -n '2,/^set -euo/p' "$0" | sed '$d; s/^# \{0,1\}//'; exit 0 ;;
    *) echo "error: unknown argument $arg (try --help)" >&2; exit 1 ;;
  esac
done

NETWORK="${STELLAR_DEPLOY_NETWORK:-testnet}"
case "$NETWORK" in
  testnet) EXPECTED_PASSPHRASE="Test SDF Network ; September 2015" ;;
  local) EXPECTED_PASSPHRASE="Standalone Network ; February 2017" ;;
  *) echo "error: this script deploys to testnet (or local for a rehearsal), not '$NETWORK'" >&2; exit 1 ;;
esac
TEST_ASSET_CODE="${TEST_ASSET_CODE:-FTUSD}"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SOROBAN_DIR="$ROOT/packages/soroban"
WASM_DIR="$SOROBAN_DIR/target/stellar-build"
MANIFEST="$ROOT/deployments/$NETWORK.json"

say() { printf '==> %s\n' "$*"; }
die() { printf 'error: %s\n' "$*" >&2; exit 1; }
net=(--network "$NETWORK")

# ---------------------------------------------------------------- preflight
say "0/8 Preflight"
command -v stellar >/dev/null ||
  die "stellar-cli not found (cargo install --locked stellar-cli --version 28.1.0 --no-default-features)"
command -v node >/dev/null || die "node not found"
CLI_VERSION="$(stellar --version | head -n1)"
case "$CLI_VERSION" in
  *" 28."* | *" 29."*) ;;
  *) die "stellar-cli 28.x expected, found: $CLI_VERSION" ;;
esac
PASSPHRASE="$(stellar network ls --long 2>/dev/null | awk -v n="$NETWORK" '
  $0 ~ "^Name: "n"$" {found=1; next}
  found && /^Network passphrase:/ {sub(/^Network passphrase: /, ""); print; exit}')"
if [ -n "$PASSPHRASE" ] && [ "$PASSPHRASE" != "$EXPECTED_PASSPHRASE" ]; then
  die "the '$NETWORK' network has an unexpected passphrase: $PASSPHRASE"
fi
echo "    $CLI_VERSION, network $NETWORK"

# ---------------------------------------------------------------- identities
ensure_identity() { # name env-var-holding-secret
  local name="$1" secret_var="$2"
  if [ -n "${!secret_var:-}" ]; then
    printf '%s\n' "${!secret_var}" | stellar keys add "$name" --secret-key --overwrite >/dev/null
  elif stellar keys address "$name" >/dev/null 2>&1; then
    :
  elif [ "${GENERATE_KEYS:-0}" = "1" ]; then
    stellar keys generate "$name" >/dev/null
  else
    die "no key for $name: set $secret_var, create the identity, or run with GENERATE_KEYS=1"
  fi
  stellar keys address "$name"
}

say "1/8 Identities"
ADMIN="$(ensure_identity fondealo-admin ADMIN_SECRET_KEY)"
ISSUER="$(ensure_identity fondealo-issuer ISSUER_SECRET_KEY)"
KEEPER="$(ensure_identity fondealo-keeper KEEPER_SECRET_KEY)"
AUTHORIZER_IDENTITY="${AUTHORIZER_IDENTITY:-fondealo-authorizer}"
AUTHORIZER="$(ensure_identity "$AUTHORIZER_IDENTITY" AUTHORIZER_SECRET_KEY)"
[ "$ADMIN" != "$ISSUER" ] || die "admin and issuer must be different accounts"
[ "$ADMIN" != "$KEEPER" ] || die "admin and keeper must be different accounts"
for other in "$ADMIN" "$ISSUER" "$KEEPER"; do
  [ "$AUTHORIZER" != "$other" ] || die "the authorizer must differ from admin, issuer and keeper"
done
echo "    admin  $ADMIN  (Fondealo Testnet Deployer: pays for deployment)"
echo "    issuer $ISSUER"
echo "    keeper $KEEPER"
echo "    authorizer $AUTHORIZER  ($AUTHORIZER_IDENTITY)"

# Friendbot refuses an account that already exists, so success is judged by
# whether the account is on the ledger afterwards, not by Friendbot's answer.
on_ledger() {
  stellar ledger entry fetch account --account "$1" "${net[@]}" 2>/dev/null |
    node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{process.exit(JSON.parse(s).entries.length>0?0:1)}catch{process.exit(1)}})'
}
say "2/8 Fund with Friendbot (idempotent)"
for id in fondealo-admin fondealo-issuer fondealo-keeper "$AUTHORIZER_IDENTITY"; do
  addr="$(stellar keys address "$id")"
  if on_ledger "$addr"; then
    echo "    $id: already on the ledger"
  else
    stellar keys fund "$id" "${net[@]}" >/dev/null 2>&1 || true
    on_ledger "$addr" || die "could not fund $id ($addr) with Friendbot on $NETWORK"
    echo "    $id: funded"
  fi
done

if [ "$WALLETS_ONLY" = "1" ]; then
  cat <<EOF

Fondealo $NETWORK wallets are ready. Public addresses (safe to share):
  deployer/admin  $ADMIN
  issuer          $ISSUER
  keeper          $KEEPER
  authorizer      $AUTHORIZER
Secrets stay in this machine's stellar-cli keystore and were not printed.
To use them from the GitHub workflow, copy each into the environment
'testnet' (STELLAR_TESTNET_ADMIN_SECRET, _ISSUER_SECRET, _KEEPER_SECRET):
  stellar keys secret fondealo-admin
  stellar keys secret fondealo-issuer
  stellar keys secret fondealo-keeper
EOF
  if [ "$NETWORK" = "testnet" ]; then
    echo "Explorer: https://stellar.expert/explorer/testnet/account/$ADMIN"
  fi
  exit 0
fi

# ---------------------------------------------------------------- build
# `stellar contract build` is the official build: it sets the SDK's spec-shaking
# flag and remaps registry paths, and it is what people run by hand, so the
# hashes recorded in the manifest are comparable. The hash still depends on the
# machine that builds (paths); record the commit and compare on-chain, not
# across machines.
say "3/8 Build (stellar contract build)"
rm -rf "$WASM_DIR"
stellar contract build --manifest-path "$SOROBAN_DIR/Cargo.toml" --out-dir "$WASM_DIR" >/dev/null
sha() { sha256sum "$1" | cut -d' ' -f1; }
PASSPORT_WASM="$WASM_DIR/business_passport.wasm"
SCORE_WASM="$WASM_DIR/credit_score.wasm"
ESCROW_WASM="$WASM_DIR/loan_escrow.wasm"
for w in "$PASSPORT_WASM" "$SCORE_WASM" "$ESCROW_WASM"; do
  [ -s "$w" ] || die "missing build artifact $w"
  echo "    $(basename "$w") sha256 $(sha "$w")"
done

# ---------------------------------------------------------------- token
say "4/8 Escrowed asset"
TOKEN_SAC_ADDRESS="${TOKEN_SAC_ADDRESS:-${USDC_SAC_ADDRESS:-}}"
if [ -n "$TOKEN_SAC_ADDRESS" ]; then
  TOKEN="$TOKEN_SAC_ADDRESS"
  TOKEN_DESC="provided"
else
  ASSET="$TEST_ASSET_CODE:$ADMIN"
  TOKEN="$(stellar contract asset deploy --asset "$ASSET" --source fondealo-admin "${net[@]}" 2>/dev/null \
    || stellar contract id asset --asset "$ASSET" "${net[@]}")"
  TOKEN_DESC="$ASSET (Testnet-only test asset)"
fi
echo "    $TOKEN_DESC -> $TOKEN"

# ---------------------------------------------------------------- deploy
deploy() { # wasm alias -- constructor args...
  local wasm="$1" alias="$2"
  shift 2
  stellar contract deploy --wasm "$wasm" --source fondealo-admin "${net[@]}" --alias "$alias" "$@"
}

say "5/8 Deploy with constructors"
PASSPORT_ID="$(deploy "$PASSPORT_WASM" fondealo-passport -- --admin "$ADMIN" --issuer "$ISSUER")"
echo "    business_passport $PASSPORT_ID"
SCORE_ID="$(deploy "$SCORE_WASM" fondealo-score -- --admin "$ADMIN" --passport "$PASSPORT_ID")"
echo "    credit_score      $SCORE_ID"
ESCROW_ID="$(deploy "$ESCROW_WASM" fondealo-escrow -- --admin "$ADMIN" --passport "$PASSPORT_ID" \
  --score "$SCORE_ID" --token "$TOKEN" --keeper "$KEEPER" --authorizer "$AUTHORIZER")"
echo "    loan_escrow       $ESCROW_ID"

say "6/8 Wire (signed by admin)"
stellar contract invoke --id "$PASSPORT_ID" --source fondealo-admin "${net[@]}" \
  -- set_reputation_manager --new_manager "$SCORE_ID" >/dev/null
stellar contract invoke --id "$SCORE_ID" --source fondealo-admin "${net[@]}" \
  -- set_reporter --new_reporter "$ESCROW_ID" >/dev/null
echo "    passport.reputation_manager -> credit_score"
echo "    credit_score.reporter       -> loan_escrow"

# ---------------------------------------------------------------- manifest
say "7/8 Manifest $MANIFEST"
mkdir -p "$(dirname "$MANIFEST")"
COMMIT="$(git -C "$ROOT" rev-parse HEAD 2>/dev/null || echo unknown)"
DEPLOYED_AT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
MANIFEST="$MANIFEST" NETWORK="$NETWORK" PASSPHRASE="$EXPECTED_PASSPHRASE" COMMIT="$COMMIT" \
  DEPLOYED_AT="$DEPLOYED_AT" CLI_VERSION="$CLI_VERSION" ADMIN="$ADMIN" ISSUER="$ISSUER" \
  KEEPER="$KEEPER" AUTHORIZER="$AUTHORIZER" TOKEN="$TOKEN" TOKEN_DESC="$TOKEN_DESC" PASSPORT_ID="$PASSPORT_ID" \
  SCORE_ID="$SCORE_ID" ESCROW_ID="$ESCROW_ID" PASSPORT_SHA="$(sha "$PASSPORT_WASM")" \
  SCORE_SHA="$(sha "$SCORE_WASM")" ESCROW_SHA="$(sha "$ESCROW_WASM")" \
  node -e '
    const e = process.env;
    const m = {
      schema: 3,
      note: "Public data only. Stellar Testnet is reset periodically; these ids are not permanent.",
      network: e.NETWORK,
      networkPassphrase: e.PASSPHRASE,
      deployedAt: e.DEPLOYED_AT,
      gitCommit: e.COMMIT,
      stellarCli: e.CLI_VERSION,
      roles: { admin: e.ADMIN, issuer: e.ISSUER, keeper: e.KEEPER, authorizer: e.AUTHORIZER },
      token: { contractId: e.TOKEN, description: e.TOKEN_DESC },
      contracts: {
        businessPassport: { id: e.PASSPORT_ID, wasmHash: e.PASSPORT_SHA },
        reputation: { id: e.SCORE_ID, wasmHash: e.SCORE_SHA },
        loanEscrow: { id: e.ESCROW_ID, wasmHash: e.ESCROW_SHA },
      },
      wiring: {
        "business_passport.reputation_manager": e.SCORE_ID,
        "credit_score.reporter": e.ESCROW_ID,
      },
    };
    require("fs").writeFileSync(e.MANIFEST, JSON.stringify(m, null, 2) + "\n");
  '

if [ "${WRITE_ENV_LOCAL:-0}" = "1" ] && [ "$NETWORK" = "testnet" ]; then
  ENV_LOCAL="$ROOT/apps/web/.env.local"
  touch "$ENV_LOCAL"
  upsert() {
    if grep -q "^$1=" "$ENV_LOCAL"; then
      sed -i.bak "s|^$1=.*|$1=$2|" "$ENV_LOCAL" && rm -f "$ENV_LOCAL.bak"
    else
      echo "$1=$2" >>"$ENV_LOCAL"
    fi
  }
  upsert NEXT_PUBLIC_STELLAR_NETWORK testnet
  upsert NEXT_PUBLIC_PASSPORT_CONTRACT_ID "$PASSPORT_ID"
  upsert NEXT_PUBLIC_SCORE_CONTRACT_ID "$SCORE_ID"
  upsert NEXT_PUBLIC_ESCROW_CONTRACT_ID "$ESCROW_ID"
  upsert NEXT_PUBLIC_USDC_SAC_ADDRESS "$TOKEN"
  echo "    wrote apps/web/.env.local"
fi

# ---------------------------------------------------------------- verify
say "8/8 Verify on-chain"
"$ROOT/scripts/verify_testnet.sh" "$MANIFEST"

cat <<EOF

Deployed and verified on $NETWORK.
  business_passport  $PASSPORT_ID
  credit_score       $SCORE_ID
  loan_escrow        $ESCROW_ID
  token              $TOKEN
EOF
if [ "$NETWORK" = "testnet" ]; then
  cat <<EOF
Explorer: https://stellar.expert/explorer/testnet/contract/$PASSPORT_ID
Commit deployments/testnet.json. For the app (Vercel, Preview):
  NEXT_PUBLIC_STELLAR_NETWORK=testnet
  NEXT_PUBLIC_PASSPORT_CONTRACT_ID=$PASSPORT_ID
  NEXT_PUBLIC_SCORE_CONTRACT_ID=$SCORE_ID
  NEXT_PUBLIC_ESCROW_CONTRACT_ID=$ESCROW_ID
  NEXT_PUBLIC_USDC_SAC_ADDRESS=$TOKEN
EOF
fi
