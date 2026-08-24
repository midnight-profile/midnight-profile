#!/usr/bin/env bash
# Sync Compact keys into crates/profile-frontend/public for Trunk.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PUB="$ROOT/crates/profile-frontend/public"
MANAGED="$ROOT/contracts/managed/directory"

mkdir -p "$PUB/js" "$PUB/zk/keys"

if [[ -d "$MANAGED" ]]; then
  cp -a "$MANAGED/." "$PUB/zk/"
  rm -f "$PUB/zk/keys/transfer.prover" "$PUB/zk/keys/transfer.verifier"
fi

if [[ ! -f "$PUB/zk/keys/register.verifier" ]]; then
  echo "sync-public: missing register.verifier — run npm run compact:zk first" >&2
  exit 1
fi
