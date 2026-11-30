#!/usr/bin/env bash
# Single routine deploy step (FR-003, SC-001): build -> validate -> deploy -> start if stopped -> run.
# One-time setup first: bind (see RUNBOOK.md) and, from US3 on, the secret value.
source "$(dirname "${BASH_SOURCE[0]}")/_common.sh"
require_cli
start_ts=$(date +%s)

"$REPO_ROOT/scripts/build.sh"

cd "$REPO_ROOT"
echo "==> bundle validate"
databricks bundle validate -t "$TARGET"
echo "==> bundle deploy"
databricks bundle deploy -t "$TARGET"

state="$(app_compute_state)"
if [[ "$state" == "STOPPED" ]]; then
  echo "==> App compute STOPPED; starting $APP_NAME"
  databricks apps start "$APP_NAME" -p "$PROFILE" >/dev/null
fi

echo "==> bundle run swift_release_app (deploy source + start app)"
databricks bundle run swift_release_app -t "$TARGET"

echo "==> Deploy finished in $(( $(date +%s) - start_ts ))s"
databricks apps get "$APP_NAME" -p "$PROFILE" -o json \
  | python3 -c "import json,sys; d=json.load(sys.stdin); print('app_status:', d.get('app_status',{}).get('state'), '| compute:', d.get('compute_status',{}).get('state'), '| url:', d.get('url'))"
