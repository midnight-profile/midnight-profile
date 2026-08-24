#!/usr/bin/env bash
# Build profile-setup-wizard wasm into crates/profile-frontend/public/js/
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/crates/profile-frontend/public/js/setup-wizard"
TARGET="$ROOT/target"

mkdir -p "$OUT"
rustup target add wasm32-unknown-unknown >/dev/null
cargo build -p profile-setup-wizard --target wasm32-unknown-unknown --release --features csr --target-dir "$TARGET"
wasm-bindgen "$TARGET/wasm32-unknown-unknown/release/profile_setup_wizard.wasm" \
  --target web --out-dir "$OUT" --no-typescript

cat > "$ROOT/crates/profile-frontend/public/js/profile-setup-wizard.js" <<'EOF'
import init from "./setup-wizard/profile_setup_wizard.js";

await init();
window.__profileSetupWizardReady = true;
EOF

echo "profile-setup-wizard → $OUT"
