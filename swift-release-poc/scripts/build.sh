#!/usr/bin/env bash
# Build the SPA into src/backend/static and export backend requirements.txt (research R7, R8).
source "$(dirname "${BASH_SOURCE[0]}")/_common.sh"

echo "==> Building frontend"
# gen:api regenerates the typed client from FastAPI OpenAPI; a drifted client fails tsc (POC 12 R5).
(cd "$REPO_ROOT/src/frontend" && npm ci --no-audit --no-fund && npm run gen:api && npm run build)

echo "==> Exporting src/backend/requirements.txt"
(cd "$REPO_ROOT/src/backend" && uv export --no-hashes --no-dev --no-header --frozen > requirements.txt)

test -f "$REPO_ROOT/src/backend/static/index.html" || { echo "ERROR: static/index.html missing" >&2; exit 1; }
echo "==> Build OK"
