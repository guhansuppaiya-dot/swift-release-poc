#!/usr/bin/env bash
# Lighthouse accessibility for POC 12: 3 pages x 2 themes -> evidence/a11y-<UTC>.json (SC-003).
#
#   BASE_URL=https://<app-url> DATABRICKS_BEARER=<token> scripts/a11y_poc12.sh   # deployed
#   BASE_URL=http://localhost:8000 scripts/a11y_poc12.sh                         # local build
#
# Dark mode: the app's default theme is "system", so Chrome's forced dark colour scheme is used
# (analyze U1). Headers go through a private temp file (never on the command line, never in
# evidence). Browser: CHROME_PATH, a system Chrome, or the cached Playwright Chromium (see below).
source "$(dirname "${BASH_SOURCE[0]}")/_common.sh"

BASE_URL="${BASE_URL:-http://localhost:8000}"
BASE_URL="${BASE_URL%/}"
EVIDENCE_DIR="$REPO_ROOT/specs/002-frontend-foundation/evidence"
FRONTEND="$REPO_ROOT/src/frontend"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT="$EVIDENCE_DIR/a11y-$STAMP.json"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
chmod 700 "$WORK"

# Browser for Lighthouse (analyze U1): CHROME_PATH, else a system Chrome/Chromium, else the newest
# Chromium already in ~/.cache/ms-playwright (left over from POC 12's first build; no npm package
# needed). In WSL that Chromium needs the libraries unpacked to ~/.local/pw-libs (finding F12-06).
if [[ -z "${CHROME_PATH:-}" ]]; then
  for c in google-chrome google-chrome-stable chromium chromium-browser; do
    if command -v "$c" >/dev/null 2>&1; then CHROME_PATH="$(command -v "$c")"; break; fi
  done
fi
if [[ -z "${CHROME_PATH:-}" ]]; then
  CHROME_PATH="$(ls -1d "$HOME"/.cache/ms-playwright/chromium-*/chrome-linux*/chrome 2>/dev/null | sort -V | tail -n 1)"
fi
if [[ -z "${CHROME_PATH:-}" || ! -x "$CHROME_PATH" ]]; then
  echo "No Chrome/Chromium found. Install Chrome or set CHROME_PATH (quickstart §1)." >&2
  exit 2
fi
export CHROME_PATH
PW_LIBS="${PW_LIBS:-$HOME/.local/pw-libs/root/usr/lib/x86_64-linux-gnu}"
if [[ -d "$PW_LIBS" ]]; then
  export LD_LIBRARY_PATH="$PW_LIBS${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
fi
echo "==> Chrome: $CHROME_PATH"

HEADERS="$WORK/headers.json"
python3 - "$HEADERS" "$BASE_URL" <<'PY'
import json, os, sys
path, base = sys.argv[1], sys.argv[2]
h = {}
if os.environ.get("DATABRICKS_BEARER"):
    h["Authorization"] = "Bearer " + os.environ["DATABRICKS_BEARER"]
if "localhost" in base or "127.0.0.1" in base:
    h["X-Forwarded-Email"] = "qc.analyst@example.com"
    h["X-Forwarded-Preferred-Username"] = "QC Analyst"
fd = os.open(path, os.O_WRONLY | os.O_CREAT, 0o600)
with os.fdopen(fd, "w") as f:
    json.dump(h, f)
PY

# First case id for the detail page.
CASE_ID="$(python3 - "$HEADERS" "$BASE_URL" <<'PY'
import json, sys, urllib.request
headers = json.load(open(sys.argv[1]))
req = urllib.request.Request(sys.argv[2] + "/api/cases?page_size=25", headers=headers)
print(json.load(urllib.request.urlopen(req, timeout=30))["items"][0]["case_id"])
PY
)"

declare -A PAGES=([home]="/" [worklist]="/worklist" [case]="/cases/$CASE_ID")
RESULTS="$WORK/results.jsonl"
: > "$RESULTS"
for page in home worklist case; do
  for theme in light dark; do
    flags="--headless=new --no-sandbox --disable-gpu --window-size=1440,900"
    if [[ "$theme" == dark ]]; then
      flags="$flags --force-dark-mode --blink-settings=preferredColorScheme=0"
    else
      flags="$flags --blink-settings=preferredColorScheme=1"
    fi
    report="$WORK/$page-$theme.json"
    echo "==> Lighthouse accessibility: $page ($theme)"
    (cd "$FRONTEND" && npx --no-install lighthouse "$BASE_URL${PAGES[$page]}" \
      --only-categories=accessibility --output=json --output-path="$report" --quiet \
      --preset=desktop --max-wait-for-load=45000 \
      --extra-headers="$HEADERS" --chrome-flags="$flags") || { echo "Lighthouse failed for $page/$theme" >&2; exit 1; }
    python3 - "$report" "$page" "$theme" >> "$RESULTS" <<'PY'
import json, sys
r = json.load(open(sys.argv[1]))
cat = r["categories"]["accessibility"]
failing = sorted(
    a["id"] for a in (r["audits"][ref["id"]] for ref in cat["auditRefs"] if ref["weight"] > 0)
    if a.get("score") is not None and a["score"] < 1
)
print(json.dumps({"page": sys.argv[2], "theme": sys.argv[3],
                  "score": round(cat["score"] * 100), "failing_audits": failing,
                  "lighthouse": r.get("lighthouseVersion")}))
PY
  done
done

mkdir -p "$EVIDENCE_DIR"
python3 - "$RESULTS" "$OUT" "$BASE_URL" <<'PY'
import json, sys, urllib.parse
rows = [json.loads(l) for l in open(sys.argv[1]) if l.strip()]
host = urllib.parse.urlparse(sys.argv[3]).netloc
json.dump({"base_host": host, "threshold": 90, "results": rows}, open(sys.argv[2], "w"), indent=2)
for r in rows:
    print(f"{r['page']:>9} {r['theme']:<5} {r['score']:>3}  {', '.join(r['failing_audits'])}")
PY
echo "==> Wrote ${OUT#$REPO_ROOT/}"
