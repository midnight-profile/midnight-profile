#!/usr/bin/env bash
# Local Pages preview — always serves dist/ via spa-server.py.
# Directory: Trunk build then serve. Setup: static wizard dist.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
# shellcheck source=pages-env.sh
source "$ROOT/scripts/pages-env.sh"

PORT="${PORT:-4173}"
BIND="${BIND:-127.0.0.1}"
export PORT BIND

if [[ ! -f crates/profile-frontend/public/js/midnight-profile.js ]]; then
  echo "missing public/js/midnight-profile.js — run: npm run bridge && bash scripts/sync-public.sh" >&2
  exit 1
fi
if [[ ! -f crates/profile-frontend/public/style.css ]]; then
  npm run css
fi

pages_prepare_wizard_assets
pages_write_html

if pages_is_setup; then
  pages_serve
fi

pages_trunk_build
pages_serve
