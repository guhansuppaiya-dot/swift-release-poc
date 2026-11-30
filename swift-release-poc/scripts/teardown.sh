#!/usr/bin/env bash
# Teardown (FR-018, SC-007, research R12).
#   stop    - stop app compute, keep app + URL + bundle definitions (use between sessions)
#   destroy - remove bundle-managed resources INCLUDING app swift-hello and its URL (POC close only)
source "$(dirname "${BASH_SOURCE[0]}")/_common.sh"
require_cli
cd "$REPO_ROOT"

case "${1:-}" in
  stop)
    echo "==> Stopping $APP_NAME"
    databricks apps stop "$APP_NAME" -p "$PROFILE" >/dev/null
    ;;
  destroy)
    echo "WARNING: this deletes app '$APP_NAME' (and its URL + service principal), the job and the secret scope."
    read -r -p "Type the app name to confirm: " answer
    [[ "$answer" == "$APP_NAME" ]] || { echo "Aborted."; exit 1; }
    databricks bundle destroy -t "$TARGET" --auto-approve
    ;;
  *)
    echo "Usage: $0 stop|destroy" >&2; exit 2
    ;;
esac

echo "==> Teardown check"
uv run --project "$REPO_ROOT" "$REPO_ROOT/scripts/verify_poc1.py" --profile "$PROFILE" --teardown-check
