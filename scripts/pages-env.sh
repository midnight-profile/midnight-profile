# Shared Pages helpers (source from build-pages.sh / serve-pages.sh).
# Caller must set ROOT to the repo root first.

PUBLIC_PATH="${PROFILE_PUBLIC_PATH:-/midnight-profile/}"
case "$PUBLIC_PATH" in
  */) ;;
  *) PUBLIC_PATH="${PUBLIC_PATH}/" ;;
esac

# Unset PROFILE_CONTRACT → DEFAULT_CONTRACT (directory mode).
# Explicit empty (PROFILE_CONTRACT=) → setup mode. Do not export empty in CI.
DEFAULT_CONTRACT='e89a0376f1aef52b34ab9ab8925adc934357b1f837d42b8c8a03c061fb647ede'
if [[ -v PROFILE_CONTRACT ]]; then
  CONTRACT="${PROFILE_CONTRACT}"
else
  CONTRACT="$DEFAULT_CONTRACT"
fi

INDEXER="${PROFILE_INDEXER:-https://indexer.preview.midnight.network/api/v4/graphql}"
if [[ -n "${PROFILE_INDEXER_WS:-}" ]]; then
  INDEXER_WS="$PROFILE_INDEXER_WS"
else
  INDEXER_WS="${INDEXER/https:/wss:}"
  INDEXER_WS="${INDEXER_WS/http:/ws:}"
  INDEXER_WS="${INDEXER_WS%/}/ws"
fi

export CONTRACT INDEXER INDEXER_WS PUBLIC_PATH

pages_is_setup() {
  [[ -z "$CONTRACT" ]]
}

# Build wizard wasm for setup; strip it for directory mode.
# Pass "force" to always rebuild the wizard (CI / build:pages).
pages_prepare_wizard_assets() {
  local js="$ROOT/crates/profile-frontend/public/js"
  mkdir -p "$js"
  if pages_is_setup; then
    if [[ "${1:-}" == "force" || ! -f "$js/profile-setup-wizard.js" ]]; then
      bash "$ROOT/scripts/build-setup-wizard.sh"
    fi
  else
    rm -rf "$js/setup-wizard" "$js/profile-setup-wizard.js"
  fi
}

pages_write_html() {
  if pages_is_setup; then
    python3 "$ROOT/scripts/pages-html.py" setup --root "$ROOT"
  else
    python3 "$ROOT/scripts/pages-html.py" directory --root "$ROOT"
  fi
}

# Directory mode only: Trunk → dist/ (+ 404.html SPA fallback for Pages).
pages_trunk_build() {
  rm -rf "$ROOT/dist"
  env -u NO_COLOR trunk build \
    --config "$ROOT/crates/profile-frontend/Trunk.toml" \
    --release \
    --public-url "$PUBLIC_PATH"
  cp -f "$ROOT/dist/index.html" "$ROOT/dist/404.html"
}

pages_serve() {
  local port="${PORT:-4173}"
  local bind="${BIND:-127.0.0.1}"
  echo "Open http://${bind}:${port}${PUBLIC_PATH}"
  exec python3 "$ROOT/scripts/spa-server.py" \
    --root "$ROOT/dist" \
    --prefix "${PUBLIC_PATH%/}" \
    --port "$port" \
    --bind "$bind"
}
