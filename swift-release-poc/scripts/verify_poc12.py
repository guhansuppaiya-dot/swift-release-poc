"""POC 12 verification script (specs/002-frontend-foundation/contracts/verify-cli.md).

Checks the deployed frontend foundation (P1-P7) and writes evidence to
specs/002-frontend-foundation/evidence/verify-<UTC>.json|md. Reuses verify_poc1 (P1 = V1-V8).

Usage:
  uv run scripts/verify_poc12.py [--profile swift-poc] [--teardown-check]

Rules: emails masked, tokens never written. Exit codes: 0 = no FAIL, 1 = FAIL, 2 = config/auth.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
import time
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))

import verify_poc1 as v  # noqa: E402

PASS, FAIL, SKIP = v.PASS, v.FAIL, v.SKIP
REPO_ROOT = v.REPO_ROOT
DEFAULT_EVIDENCE_DIR = REPO_ROOT / "specs" / "002-frontend-foundation" / "evidence"
STATUSES = [
    "awaiting_decision",
    "sqa_review",
    "awaiting_signature",
    "posting",
    "posted",
    "posting_failed",
    "rejected",
]
EXPECTED_TOTAL = 500
TIMING_LIMIT_MS = 1000
A11Y_MIN = 90
SPA_MARKER = '<div id="root">'


@dataclass
class Ctx:
    """POC 1 context plus a POST helper and the evidence folder (fakes in tests)."""

    base: v.Context
    http_post: Callable[[str, dict[str, Any]], Any]
    evidence_dir: Path
    clock: Callable[[], float] = time.perf_counter
    # GET over one kept-alive connection, like a browser (F12-07); defaults to base.http_get.
    timed_get: Callable[[str], Any] | None = None
    cache: dict[str, Any] = field(default_factory=dict)

    def get(self, path: str) -> Any:
        return self.base.http_get(path)

    def get_json(self, path: str) -> Any:
        r = self.get(path)
        if r.status_code != 200:
            raise RuntimeError(f"GET {path} -> {r.status_code}")
        return r.json()

    def first_case(self) -> dict[str, Any]:
        if "first" not in self.cache:
            self.cache["first"] = self.get_json("/api/cases?page_size=25")["items"][0]
        return self.cache["first"]


def p95(samples: list[float]) -> float:
    s = sorted(samples)
    return s[max(0, math.ceil(0.95 * len(s)) - 1)] if s else math.inf


# --------------------------------------------------------------------------- checks


def check_p1_regression(ctx: Ctx) -> list[v.CheckResult]:
    """POC 1 regression: V1-V8 against the same app (SC-008)."""
    rec = v.EvidenceRecord(run_at_utc=ctx.base.record.run_at_utc, mode="verify")
    sub = v.Context(**{**ctx.base.__dict__, "record": rec, "cache": {}})
    v.run_checks(sub, teardown=False)
    ok = all(c.result == PASS for c in rec.checks)
    summary = v.CheckResult(
        "P1",
        "POC 1 regression (V1-V8)",
        PASS if ok else FAIL,
        ", ".join(f"{c.id}={c.result}" for c in rec.checks),
    )
    ctx.base.record.secret_leak_matches = rec.secret_leak_matches
    return [summary] + [
        v.CheckResult(f"P1/{c.id}", c.description, c.result, c.detail) for c in rec.checks
    ]


def check_p2_deep_links(ctx: Ctx) -> v.CheckResult:
    """Deep links return the SPA (SC-001, FR-006)."""
    paths = [
        "/",
        "/worklist?status=posted&page=2",
        f"/cases/{ctx.first_case()['case_id']}",
        "/no-such-page",
    ]
    bad = []
    for path in paths:
        r = ctx.get(path)
        ctype = r.headers.get("content-type", "") if hasattr(r, "headers") else ""
        if r.status_code != 200 or "text/html" not in ctype or SPA_MARKER not in r.text:
            bad.append(f"{path} -> {r.status_code} {ctype or '?'}")
    return v.CheckResult(
        "P2",
        "Deep links serve the SPA",
        FAIL if bad else PASS,
        "; ".join(bad) or f"{len(paths)} paths 200 text/html",
    )


def check_p3_consistency(ctx: Ctx) -> v.CheckResult:
    """Summary total = 500 = sum(by_status) = per-status list totals (SC-010)."""
    s = ctx.get_json("/api/cases/summary")
    counts = {b["status"]: b["count"] for b in s["by_status"]}
    problems = []
    if s["total"] != EXPECTED_TOTAL:
        problems.append(f"total={s['total']}")
    if sum(counts.values()) != s["total"]:
        problems.append(f"sum={sum(counts.values())}")
    if [b["status"] for b in s["by_status"]] != STATUSES:
        problems.append("status order")
    for status in STATUSES:
        listed = ctx.get_json(f"/api/cases?status={status}")["total"]
        if listed != counts.get(status):
            problems.append(f"{status}: list={listed} summary={counts.get(status)}")
    return v.CheckResult(
        "P3",
        "Summary matches worklist totals",
        FAIL if problems else PASS,
        "; ".join(problems) or f"total={s['total']}, 7 statuses consistent",
    )


def check_p4_paging(ctx: Ctx) -> v.CheckResult:
    """Page size, clamp past the end, asc/desc reversal (FR-008, FR-009)."""
    problems = []
    page = ctx.get_json("/api/cases?page_size=50")
    if len(page["items"]) > 50:
        problems.append(f"page_size=50 returned {len(page['items'])}")
    last_expected = max(1, math.ceil(page["total"] / 100))
    clamped = ctx.get_json("/api/cases?page=999&page_size=100")
    if clamped["page"] != last_expected:
        problems.append(f"clamp page={clamped['page']} expected {last_expected}")
    asc = ctx.get_json("/api/cases?sort=created_at&order=asc&page_size=100")["items"]
    desc_last = clamped["items"]  # default sort is created_at desc; last page ends with oldest
    a = [i["created_at"] for i in asc]
    if a != sorted(a):
        problems.append("asc not ordered")
    if not asc or not desc_last or asc[0]["case_id"] != desc_last[-1]["case_id"]:
        problems.append("asc first != desc last")
    return v.CheckResult(
        "P4",
        "Paging contract",
        FAIL if problems else PASS,
        "; ".join(problems) or f"clamp->{last_expected}, sort reversal ok",
    )


def check_p5_decision(ctx: Ctx) -> v.CheckResult:
    """Decision mock: 422/422/409/202 preview, state unchanged (FR-015-017, SC-005)."""
    c = ctx.first_case()
    url = f"/api/cases/{c['case_id']}/decision"
    got = {
        "empty": ctx.http_post(url, {}).status_code,
        "reject_no_reason": ctx.http_post(
            url, {"decision": "reject", "version": c["version"]}
        ).status_code,
        "stale": ctx.http_post(
            url, {"decision": "approve", "version": c["version"] + 1}
        ).status_code,
    }
    ok = ctx.http_post(url, {"decision": "approve", "version": c["version"]})
    got["approve"] = ok.status_code
    preview = ok.status_code == 202 and ok.json().get("preview") is True
    after = ctx.get_json(f"/api/cases/{c['case_id']}")
    unchanged = (after["status"], after["version"]) == (c["status"], c["version"])
    expected = {"empty": 422, "reject_no_reason": 422, "stale": 409, "approve": 202}
    passed = got == expected and preview and unchanged
    detail = ", ".join(f"{k}={val}" for k, val in got.items())
    return v.CheckResult(
        "P5",
        "Decision mock",
        PASS if passed else FAIL,
        f"{detail}, preview={preview}, unchanged={unchanged}",
    )


TIMING_QUERIES = [
    "page=1",
    "page=2",
    "page=3",
    "page=4",
    "page_size=100",
    "page_size=25&page=7",
    "sort=material&order=asc",
    "sort=material&order=desc",
    "sort=vendor&order=asc",
    "sort=status&order=asc",
    "status=posted",
    "status=sqa_review&page=2",
    "bucket=exception",
    "plant=PLT-02",
    "plant=PLT-05&sort=inspection_lot&order=asc",
    "q=SKU-1",
    "q=89",
    "status=awaiting_decision&bucket=release",
    "sort=po_number&order=desc&page=3",
    "page=999&page_size=25",
]


def check_p6_api_timing(ctx: Ctx) -> v.CheckResult:
    """API round trip, 20 varied list requests, p95 < 1000 ms (SC-002 supporting)."""
    samples = []
    for q in TIMING_QUERIES:
        t0 = ctx.clock()
        r = (ctx.timed_get or ctx.get)(f"/api/cases?{q}")
        samples.append((ctx.clock() - t0) * 1000)
        if r.status_code != 200:
            return v.CheckResult("P6", "API timing", FAIL, f"{q} -> {r.status_code}")
    value = round(p95(samples), 1)
    ctx.base.record.timings["api_list_p95_ms"] = value
    ctx.base.record.timings["api_list_p50_ms"] = round(sorted(samples)[len(samples) // 2], 1)
    return v.CheckResult(
        "P6",
        "API list timing p95 < 1000 ms",
        PASS if value < TIMING_LIMIT_MS else FAIL,
        f"n={len(samples)} p95={value} ms",
    )


def newest(evidence_dir: Path, prefix: str) -> Path | None:
    files = sorted(evidence_dir.glob(f"{prefix}-*.json"))
    return files[-1] if files else None


def check_p7_browser(ctx: Ctx) -> list[v.CheckResult]:
    """Browser evidence: timing p95, accessibility >= 90 x 6, e2e passed (SC-002/003/007)."""
    out = []
    t = newest(ctx.evidence_dir, "worklist-timing")
    if t is None:
        out.append(v.CheckResult("P7a", "Worklist timing (browser)", SKIP, "no evidence file"))
    else:
        d = json.loads(t.read_text())
        ok = d.get("count", len(d.get("samples", []))) >= 20 and d["p95_ms"] <= TIMING_LIMIT_MS
        out.append(
            v.CheckResult(
                "P7a",
                "Worklist timing (browser) p95 <= 1 s",
                PASS if ok else FAIL,
                f"{t.name}: n={d.get('count')} p95={d['p95_ms']} ms host={d.get('base_host')}",
            )
        )
    a = newest(ctx.evidence_dir, "a11y")
    if a is None:
        out.append(v.CheckResult("P7b", "Accessibility (Lighthouse)", SKIP, "no evidence file"))
    else:
        d = json.loads(a.read_text())
        rows = d["results"] if isinstance(d, dict) else d
        low = [f"{r['page']}/{r['theme']}={r['score']}" for r in rows if r["score"] < A11Y_MIN]
        ok = len(rows) >= 6 and not low
        scores = ", ".join(f"{r['page']}/{r['theme']}={r['score']}" for r in rows)
        out.append(
            v.CheckResult(
                "P7b",
                "Accessibility >= 90 (3 pages x 2 themes)",
                PASS if ok else FAIL,
                f"{a.name}: {scores}",
            )
        )
    e = newest(ctx.evidence_dir, "e2e")
    if e is None:
        out.append(v.CheckResult("P7c", "E2E smoke", SKIP, "no evidence file"))
    else:
        d = json.loads(e.read_text())
        out.append(
            v.CheckResult(
                "P7c",
                "E2E smoke walkthrough",
                PASS if d.get("status") == "passed" else FAIL,
                f"{e.name}: {d.get('status')} host={d.get('base_host')}",
            )
        )
    return out


# --------------------------------------------------------------------------- runner


def run_checks(ctx: Ctx, teardown: bool) -> v.EvidenceRecord:
    rec = ctx.base.record
    if teardown:
        steps: list[Callable[[Any], Any]] = [
            lambda c: v.check_t1_compute_stopped(c.base),
            lambda c: v.check_t2_no_active_runs(c.base),
        ]
    else:
        steps = [
            check_p1_regression,
            check_p2_deep_links,
            check_p3_consistency,
            check_p4_paging,
            check_p5_decision,
            check_p6_api_timing,
            check_p7_browser,
        ]
    for step in steps:
        try:
            out = step(ctx)
        except Exception as e:  # a failing check must not abort the others
            name = getattr(step, "__name__", "check")
            out = v.CheckResult(
                name, step.__doc__ or name, FAIL, f"{type(e).__name__}: {str(e)[:200]}"
            )
        rec.checks.extend(out if isinstance(out, list) else [out])
    # Sub-results of P1 are informational; the outcome uses top-level checks only.
    rec.outcome = v.aggregate_outcome([c for c in rec.checks if "/" not in c.id])
    return rec


def build_ctx(args: argparse.Namespace, record: v.EvidenceRecord) -> Ctx:
    import httpx

    ns = argparse.Namespace(
        **{**vars(args), "job": "poc1_secret_check", "scope": args.scope, "key": "demo-key"}
    )
    base = v.build_context(ns, record)

    def http_post(path: str, body: dict[str, Any]) -> Any:
        url = (base.app().url or "").rstrip("/") + path
        headers = base.w.config.authenticate()
        return httpx.post(url, json=body, headers=headers, timeout=30)

    session = httpx.Client(timeout=30)
    headers: dict[str, str] = {}

    def timed_get(path: str) -> Any:
        if not headers:  # authenticate once; reuse one TLS connection (F12-07)
            headers.update(base.w.config.authenticate())
            session.get((base.app().url or "").rstrip("/") + "/api/health", headers=headers)
        return session.get((base.app().url or "").rstrip("/") + path, headers=headers)

    return Ctx(base=base, http_post=http_post, evidence_dir=args.evidence_dir, timed_get=timed_get)


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--profile", default="swift-poc")
    p.add_argument("--app", default="swift-hello")
    p.add_argument("--scope", default="swift-poc-guhan")
    p.add_argument("--evidence-dir", type=Path, default=DEFAULT_EVIDENCE_DIR)
    p.add_argument("--teardown-check", action="store_true")
    return p.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    mode = "teardown-check" if args.teardown_check else "verify"
    record = v.EvidenceRecord(
        run_at_utc=datetime.now(UTC).replace(microsecond=0).isoformat(), mode=mode
    )
    try:
        ctx = build_ctx(args, record)
        ctx.base.w.current_user.me()
    except Exception as e:
        print(f"Configuration/auth error: {type(e).__name__}: {e}", file=sys.stderr)
        return 2
    run_checks(ctx, teardown=args.teardown_check)
    json_path, _ = v.write_evidence(record, args.evidence_dir, title="POC 12 verification")
    for c in record.checks:
        print(f"{c.id:>6}  {c.result:<4}  {c.description}  -  {c.detail}")
    print(f"\nOutcome: {record.outcome}\nEvidence: {json_path.relative_to(REPO_ROOT)}")
    return v.exit_code_for(record.outcome)


if __name__ == "__main__":
    sys.exit(main())
