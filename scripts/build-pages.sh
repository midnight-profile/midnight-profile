#!/usr/bin/env bash
# Build GitHub Pages artifact into dist/.
# Directory: Trunk + Leptos. Setup: static wizard only (no directory wasm).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
# shellcheck source=pages-env.sh
source "$ROOT/scripts/pages-env.sh"

npm run compact:zk
npm run bridge
bash scripts/sync-public.sh
pages_prepare_wizard_assets force
npm run css
pages_write_html

if pages_is_setup; then
  echo "pages ready in dist/ (base $PUBLIC_PATH) — SETUP MODE (no directory wasm)"
  exit 0
fi

pages_trunk_build
echo "pages ready in dist/ (base $PUBLIC_PATH) contract ${CONTRACT:0:12}…"
