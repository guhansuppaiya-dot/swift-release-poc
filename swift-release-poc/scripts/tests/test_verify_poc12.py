import json
from types import SimpleNamespace as NS
from urllib.parse import parse_qs, urlparse

import pytest
import verify_poc1 as v
import verify_poc12 as p

STATUSES = p.STATUSES
COUNTS = dict(zip(STATUSES, [118, 88, 56, 40, 118, 38, 42], strict=True))
FIRST = {
    "case_id": "11111111-1111-4111-8111-111111111111",
    "status": "posted",
    "version": 2,
    "created_at": "2026-09-01T00:00:00Z",
}


class Resp:
    def __init__(self, status=200, body=None, text=None, ctype="application/json"):
        self.status_code = status
        self._body = body if body is not None else {}
        self.text = text if text is not None else json.dumps(self._body)
        self.headers = {"content-type": ctype}

    def json(self):
        return self._body


class FakeApi:
    """Just enough of the cases API for P2-P6."""

    def __init__(self, **overrides):
        self.o = overrides
        self.posts = []

    def get(self, path):
        u = urlparse(path)
        q = {k: v[0] for k, v in parse_qs(u.query).items()}
        if not u.path.startswith("/api/"):
            if self.o.get("html_status"):
                return Resp(self.o["html_status"], text="", ctype="text/plain")
            return Resp(text='<html><div id="root"></div></html>', ctype="text/html; charset=utf-8")
        if u.path == "/api/cases/summary":
            total = self.o.get("total", 500)
            by = [{"status": s, "count": c} for s, c in COUNTS.items()]
            return Resp(body={"total": total, "by_status": by})
        if u.path == "/api/cases":
            if "status" in q:
                n = COUNTS[q["status"]] + self.o.get("status_skew", 0)
                return Resp(body={"total": n, "page": 1, "page_size": 50, "items": [FIRST]})
            size = int(q.get("page_size", 50))
            page = int(q.get("page", 1))
            items = [
                {**FIRST, "case_id": f"id-{i}", "created_at": f"2026-10-{i + 1:02d}"}
                for i in range(min(size, 3))
            ]
            if q.get("order") == "asc":
                items = [FIRST, *items]
            if page == 999:
                last = self.o.get("clamp_page", 5)
                return Resp(
                    body={"total": 500, "page": last, "page_size": size, "items": [*items, FIRST]}
                )
            return Resp(
                body={
                    "total": 500,
                    "page": page,
                    "page_size": size,
                    "items": self.o.get("items", [FIRST, *items])[: size + 1]
                    if self.o.get("oversize")
                    else [FIRST, *items][:size],
                }
            )
        if u.path == f"/api/cases/{FIRST['case_id']}":
            return Resp(body={**FIRST, "version": FIRST["version"] + self.o.get("drift", 0)})
        return Resp(404, body={"detail": "Not Found"})

    def post(self, path, body):
        self.posts.append(body)
        if "decision" not in body:
            return Resp(422)
        if body["decision"] != "approve" and not body.get("reason"):
            return Resp(self.o.get("reject_status", 422))
        if body["version"] != FIRST["version"]:
            return Resp(409, body={"current_version": FIRST["version"]})
        return Resp(202, body={"preview": self.o.get("preview", True)})


def make_ctx(tmp_path, api=None, clock=None):
    api = api or FakeApi()
    rec = v.EvidenceRecord(run_at_utc="2026-11-30T10:00:00+00:00", mode="verify")
    base = v.Context(
        w=NS(),
        app_name="swift-hello",
        job_name="j",
        scope="s",
        key="k",
        http_get=api.get,
        record=rec,
    )
    ticks = iter(range(0, 10_000, 1)) if clock is None else clock
    return p.Ctx(
        base=base,
        http_post=api.post,
        evidence_dir=tmp_path,
        clock=(lambda: next(ticks) / 100) if clock is None else clock,
    )


# ---------------------------------------------------------------- P1


def test_p1_delegates_and_prefixes(tmp_path, monkeypatch):
    def fake_run(ctx, teardown):
        ctx.record.checks = [v.CheckResult("V1", "d", v.PASS), v.CheckResult("V8", "leak", v.PASS)]
        ctx.record.secret_leak_matches = 0
        return ctx.record

    monkeypatch.setattr(v, "run_checks", fake_run)
    ctx = make_ctx(tmp_path)
    out = p.check_p1_regression(ctx)
    assert out[0].id == "P1" and out[0].result == v.PASS
    assert [c.id for c in out[1:]] == ["P1/V1", "P1/V8"]
    assert ctx.base.record.secret_leak_matches == 0


def test_p1_fails_when_any_v_fails(tmp_path, monkeypatch):
    def fake_run(ctx, teardown):
        ctx.record.checks = [v.CheckResult("V3", "health", v.FAIL, "500")]
        return ctx.record

    monkeypatch.setattr(v, "run_checks", fake_run)
    assert p.check_p1_regression(make_ctx(tmp_path))[0].result == v.FAIL


# ---------------------------------------------------------------- P2-P6


def test_p2_html_detection(tmp_path):
    assert p.check_p2_deep_links(make_ctx(tmp_path)).result == v.PASS


def test_p2_non_html_fails(tmp_path):
    r = p.check_p2_deep_links(make_ctx(tmp_path, FakeApi(html_status=302)))
    assert r.result == v.FAIL and "302" in r.detail


def test_p3_consistency(tmp_path):
    assert p.check_p3_consistency(make_ctx(tmp_path)).result == v.PASS


@pytest.mark.parametrize("override", [{"total": 499}, {"status_skew": 1}])
def test_p3_mismatch_fails(tmp_path, override):
    assert p.check_p3_consistency(make_ctx(tmp_path, FakeApi(**override))).result == v.FAIL


def test_p4_paging(tmp_path):
    assert p.check_p4_paging(make_ctx(tmp_path)).result == v.PASS


def test_p4_bad_clamp_fails(tmp_path):
    r = p.check_p4_paging(make_ctx(tmp_path, FakeApi(clamp_page=999)))
    assert r.result == v.FAIL and "clamp" in r.detail


def test_p5_decision_codes_and_unchanged(tmp_path):
    api = FakeApi()
    r = p.check_p5_decision(make_ctx(tmp_path, api))
    assert r.result == v.PASS, r.detail
    assert len(api.posts) == 4


@pytest.mark.parametrize("override", [{"reject_status": 202}, {"preview": False}, {"drift": 1}])
def test_p5_failures(tmp_path, override):
    assert p.check_p5_decision(make_ctx(tmp_path, FakeApi(**override))).result == v.FAIL


def test_p95():
    assert p.p95([float(i) for i in range(1, 21)]) == 19.0
    assert p.p95([]) == float("inf")


def test_p6_timing_threshold(tmp_path):
    fast = make_ctx(tmp_path)  # 10 ms per request
    r = p.check_p6_api_timing(fast)
    assert r.result == v.PASS and fast.base.record.timings["api_list_p95_ms"] == 10.0
    slow_ticks = iter(range(0, 100_000, 2))
    slow = make_ctx(tmp_path, clock=lambda: next(slow_ticks))  # 2 s per request
    assert p.check_p6_api_timing(slow).result == v.FAIL


# ---------------------------------------------------------------- P7


def write(tmp_path, name, data):
    (tmp_path / name).write_text(json.dumps(data))


def a11y_rows(score=95):
    return [
        {"page": pg, "theme": t, "score": score}
        for pg in ("home", "worklist", "case")
        for t in ("light", "dark")
    ]


def test_p7_missing_file_skip(tmp_path):
    r = p.check_p7_accessibility(make_ctx(tmp_path))
    assert r.id == "P7" and r.result == v.SKIP


def test_p7_newest_file_and_threshold(tmp_path):
    write(tmp_path, "a11y-20261130T090000Z.json", {"results": a11y_rows(score=50)})
    write(tmp_path, "a11y-20261130T100000Z.json", {"results": a11y_rows()})
    r = p.check_p7_accessibility(make_ctx(tmp_path))
    assert r.result == v.PASS and "a11y-20261130T100000Z.json" in r.detail


def test_p7_below_threshold_or_too_few_rows_fails(tmp_path):
    write(tmp_path, "a11y-1.json", a11y_rows(score=89))
    assert p.check_p7_accessibility(make_ctx(tmp_path)).result == v.FAIL
    write(tmp_path, "a11y-2.json", {"results": a11y_rows()[:5]})
    assert p.check_p7_accessibility(make_ctx(tmp_path)).result == v.FAIL


def test_p7_ignores_retired_browser_evidence(tmp_path):
    """P7a/P7c retired 2026-12-01: timing/e2e files are neither read nor reported."""
    write(tmp_path, "a11y-1.json", {"results": a11y_rows()})
    write(tmp_path, "worklist-timing-1.json", {"count": 1, "p95_ms": 9999})
    write(tmp_path, "e2e-1.json", {"status": "failed"})
    assert p.check_p7_accessibility(make_ctx(tmp_path)).result == v.PASS
    assert not hasattr(p, "check_p7_browser")


# ---------------------------------------------------------------- runner + evidence


def test_run_checks_partial_when_a11y_evidence_missing(tmp_path, monkeypatch):
    monkeypatch.setattr(
        p,
        "check_p1_regression",
        lambda ctx: [v.CheckResult("P1", "x", v.PASS), v.CheckResult("P1/V8", "y", v.SKIP)],
    )
    rec = p.run_checks(make_ctx(tmp_path), teardown=False)
    ids = [c.id for c in rec.checks]
    assert ids[:2] == ["P1", "P1/V8"] and ids[-2:] == ["P6", "P7"]
    assert "P7a" not in ids and "P7c" not in ids
    assert rec.outcome == "PARTIAL"  # P7 SKIP; P1 sub-results do not count


def test_run_checks_pass_with_a11y_evidence_only(tmp_path, monkeypatch):
    """No timing/e2e files any more: a11y evidence alone lets the outcome reach PASS."""
    monkeypatch.setattr(p, "check_p1_regression", lambda ctx: v.CheckResult("P1", "x", v.PASS))
    write(tmp_path, "a11y-1.json", {"results": a11y_rows()})
    rec = p.run_checks(make_ctx(tmp_path), teardown=False)
    assert rec.outcome == v.PASS, [(c.id, c.result, c.detail) for c in rec.checks]


def test_run_checks_exception_becomes_fail(tmp_path, monkeypatch):
    def boom(ctx):
        raise RuntimeError("down")

    monkeypatch.setattr(p, "check_p1_regression", boom)
    rec = p.run_checks(make_ctx(tmp_path), teardown=False)
    assert rec.outcome == v.FAIL and "down" in rec.checks[0].detail


def test_teardown_mode(tmp_path, monkeypatch):
    monkeypatch.setattr(v, "check_t1_compute_stopped", lambda c: v.CheckResult("T1", "c", v.PASS))
    monkeypatch.setattr(v, "check_t2_no_active_runs", lambda c: v.CheckResult("T2", "r", v.PASS))
    rec = p.run_checks(make_ctx(tmp_path), teardown=True)
    assert [c.id for c in rec.checks] == ["T1", "T2"] and rec.outcome == v.PASS


def test_evidence_has_no_token_or_full_email(tmp_path):
    ctx = make_ctx(tmp_path)
    ctx.base.record.checks.append(
        v.CheckResult("P1/V4", "me", v.PASS, f"email={v.mask_email('guhan@example.com')}")
    )
    json_path, md_path = v.write_evidence(ctx.base.record, tmp_path, title="POC 12 verification")
    text = json_path.read_text() + md_path.read_text()
    assert "guhan@example.com" not in text and "g***@example.com" in text
    assert "Bearer" not in text and "eyJ" not in text
    assert md_path.read_text().startswith("# POC 12 verification")


def test_parse_args_defaults():
    a = p.parse_args([])
    assert a.app == "swift-hello" and a.evidence_dir == p.DEFAULT_EVIDENCE_DIR


def test_p6_uses_timed_get_when_given(tmp_path):
    calls = []
    ctx = make_ctx(tmp_path)
    ctx.timed_get = lambda path: calls.append(path) or Resp(body={})
    assert p.check_p6_api_timing(ctx).result == v.PASS
    assert len(calls) == 20
