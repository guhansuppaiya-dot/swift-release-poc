# Shared helpers for POC scripts (sourced, not executed).
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PROFILE="${DATABRICKS_PROFILE:-swift-poc}"
TARGET="${BUNDLE_TARGET:-dev}"
APP_NAME="${APP_NAME:-swift-hello}"
MIN_CLI_MAJOR_MINOR="0.250"   # bundles with apps + secret_scopes need a modern CLI (v1.16+ used)

require_cli() {
  local v
  v="$(databricks --version 2>/dev/null | sed -E 's/.*v([0-9]+\.[0-9]+).*/\1/')" || true
  if [[ -z "$v" ]]; then
    echo "ERROR: databricks CLI not found on PATH" >&2; exit 2
  fi
  if [[ "$(printf '%s\n%s\n' "$MIN_CLI_MAJOR_MINOR" "$v" | sort -V | head -1)" != "$MIN_CLI_MAJOR_MINOR" ]]; then
    echo "ERROR: databricks CLI v$v is too old (an old v0.18 in ~/.local/bin may shadow v1.16+)" >&2
    exit 2
  fi
}

app_compute_state() {
  databricks apps get "$APP_NAME" -p "$PROFILE" -o json 2>/dev/null \
    | python3 -c "import json,sys; print(json.load(sys.stdin).get('compute_status',{}).get('state',''))"
}
