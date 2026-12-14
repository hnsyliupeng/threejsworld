#!/usr/bin/env bash
# Build the Rust simulation core to WebAssembly and drop it where the page looks
# for it (public/wasm/seareel_core.js + .wasm).
#
# If this is not run, the app still boots: it detects the missing module and runs
# the TypeScript mirror in src/core/ instead (the HUD says "TS MIRROR").
set -euo pipefail
cd "$(dirname "$0")/.."

if ! command -v cargo >/dev/null 2>&1; then
  echo "cargo not found — install Rust from https://rustup.rs, then re-run 'npm run build:wasm'" >&2
  exit 1
fi

echo "· adding the wasm32 target (no-op if present)"
rustup target add wasm32-unknown-unknown

echo "· building seareel-core (release, wasm)"
cargo build --release \
  --manifest-path crates/seareel-core/Cargo.toml \
  --target wasm32-unknown-unknown \
  --features wasm

if ! command -v wasm-bindgen >/dev/null 2>&1; then
  echo "· installing wasm-bindgen-cli (one time)"
  cargo install wasm-bindgen-cli --locked
fi

mkdir -p public/wasm
echo "· generating JS bindings"
wasm-bindgen --target web \
  --out-dir public/wasm \
  --out-name seareel_core \
  crates/seareel-core/target/wasm32-unknown-unknown/release/seareel_core.wasm

echo
echo "done — $(du -h public/wasm/seareel_core_bg.wasm | cut -f1) wasm module in public/wasm/"
echo "reload the page; the HUD chip should read 'RUST CORE · WASM'."
