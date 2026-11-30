"""POC 1 verification script (contracts/verify-cli.md).

Checks the deployed Databricks App / job against the spec's success criteria and writes evidence
to specs/001-databricks-app-baseline/evidence/verify-<UTC>.json|md.

Usage:
  uv run scripts/verify_poc1.py [--profile swift-poc] [--teardown-check]

Rules: emails are masked in all output; tokens and secret values are never written.
Exit codes: 0 = no FAIL (PASS or PARTIAL), 1 = at least one FAIL, 2 = configuration/auth error.
"""

from __future__ import annotations

import argparse
import base64
import itertools
import json
import subprocess
import sys
import time
from collections.abc import Callable
from dataclasses import asdict, dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_EVIDENCE_DIR = REPO_ROOT / "specs" / "001-databricks-app-baseline" / "evidence"
ME_LATENCY_LIMIT_MS = 5000

PASS, FAIL, SKIP = "PASS", "FAIL", "SKIP"


# --------------------------------------------------------------------------- results


@dataclass
class CheckResult:
    id: str
    description: str
    result: str
    detail: str = ""


@dataclass
class EvidenceRecord:
    """data-model.md EvidenceRecord."""

    run_at_utc: str
    mode: str
    checks: list[CheckResult] = field(default_factory=list)
    timings: dict[str, float] = field(default_factory=dict)
    secret_leak_matches: int | None = None
    outcome: str = PASS


def aggregate_outcome(checks: list[CheckResult]) -> str:
    """any FAIL -> FAIL; else any SKIP -> PARTIAL; else PASS."""
    results = {c.result for c in checks}
    if FAIL in results:
        return FAIL
    if SKIP in results or not checks:
        return "PARTIAL"
    return PASS


def exit_code_for(outcome: str) -> int:
    return 1 if outcome == FAIL else 0


def mask_email(email: str | None) -> str:
    """g***@domain - keep first character and domain only (Principle II/V, D1)."""
    if not email or "@" not in email:
        return "***"
    local, domain = email.split("@", 1)
    return f"{local[:1]}***@{domain}"


def compare_groups(app_groups: list[str], profile_groups: list[str]) -> tuple[bool, str]:
    a, p = set(app_groups), set(profile_groups)
    if a == p:
        return True, f"{len(a)} groups match: {', '.join(sorted(a))}"
    return False, f"missing={sorted(p - a)} extra={sorted(a - p)}"


def count_secret_matches(secret: str, texts: list[str]) -> int:
    """Count occurrences of the secret in texts. Never returns or logs the value itself."""
    if not secret:
        return 0
    return sum(t.count(secret) for t in texts)


def write_evidence(
    record: EvidenceRecord, evidence_dir: Path, title: str = "POC 1 verification"
) -> tuple[Path, Path]:
    evidence_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.fromisoformat(record.run_at_utc).strftime("%Y%m%dT%H%M%SZ")
    suffix = "-teardown" if record.mode == "teardown-check" else ""
    base = evidence_dir / f"verify-{stamp}{suffix}"
    json_path, md_path = base.with_suffix(".json"), base.with_suffix(".md")
    json_path.write_text(json.dumps(asdict(record), indent=2) + "\n")
    lines = [
        f"# {title} ({record.mode}) - {record.run_at_utc}",
        "",
        f"**Outcome**: {record.outcome}",
        "",
        "| ID | Check | Result | Detail |",
        "|---|---|---|---|",
    ]
    for c in record.checks:
        detail = c.detail.replace("|", "\\|").replace("\n", " ")
        lines.append(f"| {c.id} | {c.description} | {c.result} | {detail} |")
    if record.timings:
        lines += ["", "**Timings**: " + ", ".join(f"{k}={v}" for k, v in record.timings.items())]
    md_path.write_text("\n".join(lines) + "\n")
    return json_path, md_path


# --------------------------------------------------------------------------- context


@dataclass
class Context:
    """Live workspace access; injected so checks can be unit-tested with fakes."""

    w: Any  # databricks.sdk.WorkspaceClient
    app_name: str
    job_name: str
    scope: str
    key: str
    http_get: Callable[[str], Any]  # (path) -> response with .status_code, .json(), .text
    record: EvidenceRecord
    app_logs: Callable[[], str] = lambda: ""  # recent `databricks apps logs` output
    cache: dict[str, Any] = field(default_factory=dict)

    def app(self) -> Any:
        if "app" not in self.cache:
            self.cache["app"] = self.w.apps.get(name=self.app_name)
        return self.cache["app"]


def _enum_value(v: Any) -> str:
    return getattr(v, "value", v) if v is not None else ""


# --------------------------------------------------------------------------- checks (verify)


def check_v1_deployment(ctx: Context) -> CheckResult:
    desc = "App deployed and RUNNING"
    app = ctx.app()
    dep = getattr(app, "active_deployment", None)
    dep_state = _enum_value(getattr(getattr(dep, "status", None), "state", None))
    app_state = _enum_value(getattr(getattr(app, "app_status", None), "state", None))
    ok = dep_state == "SUCCEEDED" and app_state == "RUNNING"
    return CheckResult("V1", desc, PASS if ok else FAIL, f"deployment={dep_state} app={app_state}")


def check_v2_no_duplicate(ctx: Context) -> CheckResult:
    desc = "Exactly one app named swift-hello*"
    names = [a.name for a in ctx.w.apps.list() if a.name and a.name.startswith(ctx.app_name)]
    return CheckResult("V2", desc, PASS if len(names) == 1 else FAIL, f"apps={names}")


def check_v3_health(ctx: Context) -> CheckResult:
    desc = "GET /api/health ok"
    r = ctx.http_get("/api/health")
    if r.status_code != 200:
        return CheckResult("V3", desc, FAIL, f"HTTP {r.status_code}")
    body = r.json()
    ok = body.get("status") == "ok"
    return CheckResult(
        "V3", desc, PASS if ok else FAIL, f"python_version={body.get('python_version')}"
    )


def check_v4_v5_me(ctx: Context) -> list[CheckResult]:
    d4, d5 = "GET /api/me matches profile user + groups", "/api/me latency < 5000 ms"
    start = time.perf_counter()
    r = ctx.http_get("/api/me")
    elapsed_ms = round((time.perf_counter() - start) * 1000, 1)
    ctx.record.timings["me_ms"] = elapsed_ms
    v5_result = PASS if elapsed_ms < ME_LATENCY_LIMIT_MS else FAIL
    v5 = CheckResult("V5", d5, v5_result, f"{elapsed_ms} ms")
    if r.status_code != 200:
        return [CheckResult("V4", d4, FAIL, f"HTTP {r.status_code}"), v5]
    body = r.json()
    me = ctx.w.current_user.me()
    profile_email = (me.emails[0].value if me.emails else None) or me.user_name
    profile_groups = [g.display for g in (me.groups or []) if g.display]
    problems = []
    if (body.get("email") or "").lower() != (profile_email or "").lower():
        problems.append("email mismatch")
    if body.get("groups_status") != "ok":
        problems.append(f"groups_status={body.get('groups_status')}")
    if body.get("identity_source") != "forwarded-user":
        problems.append("identity_source not forwarded-user")
    groups_ok, groups_detail = compare_groups(body.get("groups") or [], profile_groups)
    if not groups_ok:
        problems.append("groups differ")
    detail = f"user={mask_email(body.get('email'))}; {groups_detail}"
    if problems:
        detail = "; ".join(problems) + "; " + detail
    return [CheckResult("V4", d4, FAIL if problems else PASS, detail), v5]


def check_v6_secret_status(ctx: Context) -> CheckResult:
    desc = "GET /api/secret-status available, no extra fields"
    r = ctx.http_get("/api/secret-status")
    if r.status_code != 200:
        return CheckResult("V6", desc, FAIL, f"HTTP {r.status_code}")
    body = r.json()
    problems = []
    if set(body) != {"available", "scope", "key"}:
        problems.append(f"fields={sorted(body)}")
    if body.get("available") is not True:
        problems.append("available=false")
    if (body.get("scope"), body.get("key")) != (ctx.scope, ctx.key):
        problems.append(f"names={body.get('scope')}/{body.get('key')}")
    detail = "; ".join(problems) or f"available=true scope={ctx.scope} key={ctx.key}"
    return CheckResult("V6", desc, FAIL if problems else PASS, detail)


def recent_job_runs(ctx: Context, n: int = 3) -> list[dict[str, Any]]:
    """Last n completed runs of the job: run_id, result state, task stdout (cached)."""
    if "runs" in ctx.cache:
        return ctx.cache["runs"]
    jobs = list(ctx.w.jobs.list(name=ctx.job_name))
    runs: list[dict[str, Any]] = []
    if jobs:
        listed = ctx.w.jobs.list_runs(job_id=jobs[0].job_id, completed_only=True,
                                      expand_tasks=True)
        for run in itertools.islice(listed, n):
            state = _enum_value(getattr(getattr(run, "state", None), "result_state", None))
            logs = [
                ctx.w.jobs.get_run_output(run_id=t.run_id).logs or ""
                for t in (getattr(run, "tasks", None) or [])
            ]
            runs.append({"run_id": run.run_id, "state": state, "logs": "\n".join(logs)})
    ctx.cache["runs"] = runs
    return runs


def check_v7_job_runs(ctx: Context) -> CheckResult:
    desc = "Last 3 job runs SUCCESS with SECRET_READ=OK"
    runs = recent_job_runs(ctx)
    if not runs:
        return CheckResult("V7", desc, FAIL, f"no completed runs of {ctx.job_name}")
    good = [r for r in runs if r["state"] == "SUCCESS" and "SECRET_READ=OK" in r["logs"]]
    summary = ", ".join(f"{r['run_id']}={r['state']}" for r in runs)
    ok = len(runs) >= 3 and len(good) == len(runs)
    return CheckResult("V7", desc, PASS if ok else FAIL, f"{len(good)}/{len(runs)} ok: {summary}")


def check_v8_leak_scan(ctx: Context) -> CheckResult:
    desc = "Secret value leak scan = 0"
    raw = ctx.w.secrets.get_secret(scope=ctx.scope, key=ctx.key).value or ""
    secret = base64.b64decode(raw).decode("utf-8", errors="replace").strip()
    if not secret:
        return CheckResult("V8", desc, FAIL, "secret is empty; cannot scan")
    job_texts = [r["logs"] for r in recent_job_runs(ctx)]
    logs = ctx.app_logs()
    matches = count_secret_matches(secret, [*job_texts, logs])
    del secret, raw
    ctx.record.secret_leak_matches = matches
    n_lines = logs.count("\n")
    detail = f"matches={matches} in {len(job_texts)} job outputs + app logs ({n_lines} lines)"
    return CheckResult("V8", desc, PASS if matches == 0 else FAIL, detail)


# --------------------------------------------------------------------------- checks (teardown)


def check_t1_compute_stopped(ctx: Context) -> CheckResult:
    desc = "App compute STOPPED or app absent"
    try:
        app = ctx.app()
    except Exception as e:  # NotFound after destroy
        if "does not exist" in str(e).lower() or type(e).__name__ == "NotFound":
            return CheckResult("T1", desc, PASS, "app not found (destroyed)")
        raise
    state = _enum_value(getattr(getattr(app, "compute_status", None), "state", None))
    return CheckResult("T1", desc, PASS if state == "STOPPED" else FAIL, f"compute={state}")


def check_t2_no_active_runs(ctx: Context) -> CheckResult:
    desc = "No active job runs"
    jobs = list(ctx.w.jobs.list(name=ctx.job_name))
    if not jobs:
        return CheckResult("T2", desc, PASS, f"job {ctx.job_name} not deployed")
    active = [r for j in jobs for r in ctx.w.jobs.list_runs(job_id=j.job_id, active_only=True)]
    return CheckResult("T2", desc, PASS if not active else FAIL, f"active_runs={len(active)}")


# --------------------------------------------------------------------------- runner


def run_checks(ctx: Context, teardown: bool) -> EvidenceRecord:
    rec = ctx.record
    if teardown:
        steps: list[Callable[[Context], Any]] = [check_t1_compute_stopped, check_t2_no_active_runs]
    else:
        steps = [check_v1_deployment, check_v2_no_duplicate, check_v3_health, check_v4_v5_me,
                 check_v6_secret_status, check_v7_job_runs, check_v8_leak_scan]
    for step in steps:
        try:
            out = step(ctx)
        except Exception as e:  # a failing check must not abort the others
            out = CheckResult(step.__name__, step.__doc__ or step.__name__, FAIL,
                              f"{type(e).__name__}: {str(e)[:200]}")
        rec.checks.extend(out if isinstance(out, list) else [out])
    rec.outcome = aggregate_outcome(rec.checks)
    return rec


def build_context(args: argparse.Namespace, record: EvidenceRecord) -> Context:
    import httpx
    from databricks.sdk import WorkspaceClient

    w = WorkspaceClient(profile=args.profile)
    ctx = Context(w=w, app_name=args.app, job_name=args.job, scope=args.scope, key=args.key,
                  http_get=lambda p: None, record=record)

    def http_get(path: str) -> Any:
        base = (ctx.app().url or "").rstrip("/")
        headers = w.config.authenticate()  # OAuth bearer from the CLI profile (U2M)
        return httpx.get(base + path, headers=headers, timeout=30, follow_redirects=False)

    def app_logs() -> str:
        cmd = ["databricks", "apps", "logs", args.app, "-p", args.profile, "--tail-lines", "1000"]
        out = subprocess.run(cmd, capture_output=True, text=True, timeout=120, check=False)
        return out.stdout + out.stderr

    ctx.http_get = http_get
    ctx.app_logs = app_logs
    return ctx


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--profile", default="swift-poc")
    p.add_argument("--app", default="swift-hello")
    p.add_argument("--job", default="poc1_secret_check")
    p.add_argument("--scope", default="swift-poc-guhan")
    p.add_argument("--key", default="demo-key")
    p.add_argument("--evidence-dir", type=Path, default=DEFAULT_EVIDENCE_DIR)
    p.add_argument("--teardown-check", action="store_true")
    return p.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    mode = "teardown-check" if args.teardown_check else "verify"
    record = EvidenceRecord(run_at_utc=datetime.now(UTC).replace(microsecond=0).isoformat(),
                            mode=mode)
    try:
        ctx = build_context(args, record)
        ctx.w.current_user.me()  # fail fast on auth problems
    except Exception as e:
        print(f"Configuration/auth error: {type(e).__name__}: {e}", file=sys.stderr)
        return 2
    run_checks(ctx, teardown=args.teardown_check)
    json_path, md_path = write_evidence(record, args.evidence_dir)
    for c in record.checks:
        print(f"{c.id:>3}  {c.result:<4}  {c.description}  -  {c.detail}")
    print(f"\nOutcome: {record.outcome}\nEvidence: {json_path.relative_to(REPO_ROOT)}")
    return exit_code_for(record.outcome)


if __name__ == "__main__":
    sys.exit(main())
