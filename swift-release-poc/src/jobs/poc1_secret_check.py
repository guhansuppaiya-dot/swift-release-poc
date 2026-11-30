"""POC 1 job: prove a job can read the shared secret (research R6, FR-013).

Prints exactly one line - `SECRET_READ=OK` or `SECRET_READ=FAILED reason=<missing|denied|empty>` -
and never the value, its length or a hash (FR-014, SC-005). Exit 1 on failure so the run FAILS.
"""

from __future__ import annotations

import argparse
import sys
from collections.abc import Callable

SecretGetter = Callable[[str, str], str | None]


def default_getter(scope: str, key: str) -> str | None:
    from databricks.sdk import WorkspaceClient

    return WorkspaceClient().dbutils.secrets.get(scope=scope, key=key)


def classify_error(e: Exception) -> str:
    text = f"{type(e).__name__} {e}".lower()
    if "permission" in text or "forbidden" in text or "not authorized" in text:
        return "denied"
    return "missing"


def run_as_script(argv: list[str] | None = None, get_secret: SecretGetter | None = None) -> None:
    """Entry point. Serverless runs the file in an IPython kernel, where ANY SystemExit - even
    exit code 0 - marks the task failed. So only exit (non-zero) on failure."""
    code = main(argv, get_secret)
    if code:
        sys.exit(code)


def main(argv: list[str] | None = None, get_secret: SecretGetter | None = None) -> int:
    p = argparse.ArgumentParser(description="Check the job can read the POC secret")
    p.add_argument("--scope", required=True)
    p.add_argument("--key", required=True)
    args = p.parse_args(argv)
    getter = get_secret or default_getter
    try:
        value = getter(args.scope, args.key)
    except Exception as e:  # never echo the exception text: it could contain the value
        print(f"SECRET_READ=FAILED reason={classify_error(e)}")
        return 1
    if not (value or "").strip():
        print("SECRET_READ=FAILED reason=empty")
        return 1
    print("SECRET_READ=OK")
    return 0


if __name__ == "__main__":
    run_as_script()
