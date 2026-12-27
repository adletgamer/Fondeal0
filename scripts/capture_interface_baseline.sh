#!/usr/bin/env bash
#
# Capture the public interface of each contract's Wasm, for comparing before
# and after a toolchain upgrade. Read-only: it builds and inspects, it does not
# deploy or sign anything.
#
#   scripts/capture_interface_baseline.sh [output-dir]
#
# Needs stellar-cli on PATH and the pinned Rust toolchain with the wasm32v1-none
# target (both set up by `rustup` from rust-toolchain.toml).
# Output (default docs/upgrade-baseline/interface/):
#   <contract>.interface.rs  `stellar contract info interface` output
#   <contract>.sha256        SHA-256 and size of the built Wasm
#   VERSIONS.txt             tool versions used
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${1:-$ROOT/docs/upgrade-baseline/interface}"
mkdir -p "$OUT"

command -v stellar >/dev/null || { echo "error: stellar-cli not found on PATH" >&2; exit 1; }

WASM_DIR="$ROOT/packages/soroban/target/stellar-build"
stellar contract build --locked --manifest-path "$ROOT/packages/soroban/Cargo.toml" --out-dir "$WASM_DIR"

{
  echo "date: $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "git: $(git -C "$ROOT" rev-parse HEAD)"
  echo "rustc: $(rustc --version)"
  stellar --version | head -1
} > "$OUT/VERSIONS.txt"

for name in business_passport credit_score loan_escrow; do
  wasm="$WASM_DIR/$name.wasm"
  [ -s "$wasm" ] || { echo "error: $wasm not built" >&2; exit 1; }
  stellar contract info interface --wasm "$wasm" > "$OUT/$name.interface.rs"
  printf '%s  %s bytes  %s\n' "$(sha256sum "$wasm" | cut -d' ' -f1)" "$(wc -c < "$wasm")" "$name.wasm" > "$OUT/$name.sha256"
  echo "captured $name"
done
echo "done: $OUT"
