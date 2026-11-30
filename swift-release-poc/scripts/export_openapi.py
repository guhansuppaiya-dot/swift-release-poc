"""Write the FastAPI OpenAPI document to src/frontend/openapi.json (POC 12 research R5).

Run from the backend environment (it needs FastAPI): `npm run gen:api` in src/frontend does
`uv run --project ../backend python ../../scripts/export_openapi.py && openapi-ts`.
No server is started.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src" / "backend"))

from app.main import create_app  # noqa: E402

OUT = ROOT / "src" / "frontend" / "openapi.json"


def main() -> int:
    doc = create_app().openapi()
    OUT.write_text(
        json.dumps(doc, indent=2, sort_keys=True, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    print(f"wrote {OUT.relative_to(ROOT)} ({len(doc['paths'])} paths)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
