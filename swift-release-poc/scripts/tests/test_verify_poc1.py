import base64
import json
from types import SimpleNamespace as NS

import pytest
import verify_poc1 as v

# ---------------------------------------------------------------- fakes


class Resp:
    def __init__(self, status=200, body=None):
        self.status_code = status
        self._body = body or {}
        self.text = json.dumps(self._body)

    def json(self):
        return self._body


def make_app(dep="SUCCEEDED", app_state="RUNNING", compute="ACTIVE", url="https://x.app"):
    return NS(
        name="swift-hello",
        url=url,
        active_deployment=NS(status=NS(state=NS(value=dep))),
        app_status=NS(state=NS(value=app_state)),
        compute_status=NS(state=NS(value=compute)),
    )


SECRET = "synthetic-123"


def make_run(run_id, state="SUCCESS"):
    return NS(run_id=run_id, state=NS(result_state=NS(value=state)), tasks=[NS(run_id=run_id * 10)])


def make_ws(app=None, apps=("swift-hello",), groups=("users", "elc-group"), jobs=(), runs=(),
            completed=(), outputs=None, secret=SECRET):
    outputs = outputs or {}
    me = NS(
        emails=[NS(value="guhan@example.com")],
        user_name="guhan@example.com",
        groups=[NS(display=g) for g in groups],
    )
    return NS(
        apps=NS(get=lambda name: app or make_app(), list=lambda: [NS(name=n) for n in apps]),
        current_user=NS(me=lambda: me),
        jobs=NS(
            list=lambda name: [NS(job_id=j) for j in jobs],
            list_runs=lambda job_id, active_only=False, completed_only=False, expand_tasks=False:
                iter(runs if active_only else completed),
            get_run_output=lambda run_id: NS(logs=outputs.get(run_id, "SECRET_READ=OK\n")),
        ),
        secrets=NS(get_secret=lambda scope, key: NS(
            value=base64.b64encode(secret.encode()).decode())),
    )


def make_ctx(w=None, responses=None, logs=""):
    responses = responses or {}
    rec = v.EvidenceRecord(run_at_utc="2026-11-27T12:00:00+00:00", mode="verify")
    return v.Context(
        w=w or make_ws(), app_name="swift-hello", job_name="poc1_secret_check",
        scope="swift-poc", key="demo-key",
        http_get=lambda p: responses.get(p, Resp(404)), record=rec, app_logs=lambda: logs,
    )


ME_OK = {
    "display_name": "Guhan", "email": "guhan@example.com", "user_id": "1",
    "groups": ["elc-group", "users"], "groups_status": "ok", "identity_source": "forwarded-user",
}


# ---------------------------------------------------------------- framework


@pytest.mark.parametrize(
    "results,expected",
    [
        (["PASS", "PASS"], "PASS"),
        (["PASS", "FAIL", "SKIP"], "FAIL"),
        (["PASS", "SKIP"], "PARTIAL"),
        (["SKIP"], "PARTIAL"),
        ([], "PARTIAL"),
    ],
)
def test_aggregate_outcome(results, expected):
    checks = [v.CheckResult(str(i), "d", r) for i, r in enumerate(results)]
    assert v.aggregate_outcome(checks) == expected


def test_exit_codes():
    assert v.exit_code_for("PASS") == 0
    assert v.exit_code_for("PARTIAL") == 0
    assert v.exit_code_for("FAIL") == 1


@pytest.mark.parametrize(
    "email,masked",
    [("guhan@example.com", "g***@example.com"), (None, "***"), ("nodomain", "***")],
)
def test_mask_email(email, masked):
    assert v.mask_email(email) == masked


def test_compare_groups():
    assert v.compare_groups(["a", "b"], ["b", "a"])[0]
    ok, detail = v.compare_groups(["a"], ["a", "b"])
    assert not ok and "missing=['b']" in detail


def test_count_secret_matches_never_returns_value():
    assert v.count_secret_matches("s3cr3t", ["x s3cr3t y", "s3cr3ts3cr3t", "none"]) == 3
    assert v.count_secret_matches("", ["anything"]) == 0


def test_write_evidence(tmp_path):
    rec = v.EvidenceRecord(run_at_utc="2026-11-27T12:00:00+00:00", mode="verify",
                           checks=[v.CheckResult("V1", "d", "PASS", "a|b")],
                           timings={"me_ms": 12.0}, outcome="PASS")
    j, m = v.write_evidence(rec, tmp_path)
    assert j.name == "verify-20261127T120000Z.json"
    data = json.loads(j.read_text())
    assert data["outcome"] == "PASS" and data["checks"][0]["id"] == "V1"
    assert data["timings"] == {"me_ms": 12.0}
    assert "a\\|b" in m.read_text()
    rec.mode = "teardown-check"
    j2, _ = v.write_evidence(rec, tmp_path)
    assert j2.name.endswith("-teardown.json")


# ---------------------------------------------------------------- V1-V5


def test_v1_pass_and_fail():
    assert v.check_v1_deployment(make_ctx()).result == "PASS"
    bad = make_ctx(make_ws(app=make_app(app_state="CRASHED")))
    assert v.check_v1_deployment(bad).result == "FAIL"


def test_v2_duplicates():
    assert v.check_v2_no_duplicate(make_ctx()).result == "PASS"
    dup = make_ctx(make_ws(apps=("swift-hello", "swift-hello-2", "other")))
    assert v.check_v2_no_duplicate(dup).result == "FAIL"


def test_v3_health():
    ok = make_ctx(responses={"/api/health": Resp(200, {"status": "ok", "python_version": "3.11"})})
    r = v.check_v3_health(ok)
    assert r.result == "PASS" and "3.11" in r.detail
    assert v.check_v3_health(make_ctx()).result == "FAIL"


def test_v4_v5_pass_masks_email():
    ctx = make_ctx(responses={"/api/me": Resp(200, ME_OK)})
    v4, v5 = v.check_v4_v5_me(ctx)
    assert v4.result == "PASS" and v5.result == "PASS"
    assert "guhan@example.com" not in v4.detail and "g***@example.com" in v4.detail
    assert "me_ms" in ctx.record.timings


def test_v4_detects_group_mismatch_and_unavailable():
    body = dict(ME_OK, groups=["users"], groups_status="unavailable")
    v4, _ = v.check_v4_v5_me(make_ctx(responses={"/api/me": Resp(200, body)}))
    assert v4.result == "FAIL"
    assert "groups differ" in v4.detail and "groups_status=unavailable" in v4.detail


def test_v4_http_error():
    v4, _ = v.check_v4_v5_me(make_ctx(responses={"/api/me": Resp(401)}))
    assert v4.result == "FAIL" and "401" in v4.detail


def test_v4_email_mismatch():
    body = dict(ME_OK, email="someone@else.com")
    v4, _ = v.check_v4_v5_me(make_ctx(responses={"/api/me": Resp(200, body)}))
    assert "email mismatch" in v4.detail


# ---------------------------------------------------------------- V6-V8

SECRET_OK = {"available": True, "scope": "swift-poc", "key": "demo-key"}


def test_v6_secret_status():
    ok = make_ctx(responses={"/api/secret-status": Resp(200, SECRET_OK)})
    assert v.check_v6_secret_status(ok).result == "PASS"
    extra = make_ctx(responses={"/api/secret-status": Resp(200, dict(SECRET_OK, value="x"))})
    r = v.check_v6_secret_status(extra)
    assert r.result == "FAIL" and "fields=" in r.detail
    off = make_ctx(responses={"/api/secret-status": Resp(200, dict(SECRET_OK, available=False))})
    assert "available=false" in v.check_v6_secret_status(off).detail
    assert v.check_v6_secret_status(make_ctx()).result == "FAIL"  # 404


def test_v7_three_successful_runs():
    w = make_ws(jobs=(1,), completed=[make_run(i) for i in (3, 2, 1, 0)])
    r = v.check_v7_job_runs(make_ctx(w))
    assert r.result == "PASS" and r.detail.startswith("3/3")


def test_v7_failures():
    assert v.check_v7_job_runs(make_ctx()).result == "FAIL"  # job not deployed
    few = make_ws(jobs=(1,), completed=[make_run(1), make_run(2)])
    assert v.check_v7_job_runs(make_ctx(few)).result == "FAIL"
    failed = make_ws(jobs=(1,), completed=[make_run(1), make_run(2, "FAILED"), make_run(3)])
    assert v.check_v7_job_runs(make_ctx(failed)).result == "FAIL"
    no_line = make_ws(jobs=(1,), completed=[make_run(i) for i in (1, 2, 3)],
                      outputs={10: "something else"})
    assert v.check_v7_job_runs(make_ctx(no_line)).result == "FAIL"


def test_v8_no_leak():
    w = make_ws(jobs=(1,), completed=[make_run(1)])
    ctx = make_ctx(w, logs="INFO started\nINFO identity resolved\n")
    r = v.check_v8_leak_scan(ctx)
    assert r.result == "PASS" and ctx.record.secret_leak_matches == 0
    assert SECRET not in r.detail


def test_v8_detects_leak_in_job_output_and_logs_without_echoing_value():
    w = make_ws(jobs=(1,), completed=[make_run(1)], outputs={10: f"oops {SECRET}"})
    ctx = make_ctx(w, logs=f"value={SECRET}")
    r = v.check_v8_leak_scan(ctx)
    assert r.result == "FAIL" and ctx.record.secret_leak_matches == 2
    assert SECRET not in r.detail
    assert SECRET not in json.dumps(v.asdict(ctx.record))


def test_v8_empty_secret_fails():
    r = v.check_v8_leak_scan(make_ctx(make_ws(secret="")))
    assert r.result == "FAIL"


# ---------------------------------------------------------------- teardown T1-T2


def test_t1_states():
    stopped = make_ctx(make_ws(app=make_app(compute="STOPPED")))
    assert v.check_t1_compute_stopped(stopped).result == "PASS"
    assert v.check_t1_compute_stopped(make_ctx()).result == "FAIL"


def test_t1_app_destroyed():
    class NotFound(Exception):
        pass

    def gone(name):
        raise NotFound("App swift-hello does not exist")

    w = make_ws()
    w.apps.get = gone
    assert v.check_t1_compute_stopped(make_ctx(w)).result == "PASS"


def test_t2_runs():
    assert v.check_t2_no_active_runs(make_ctx()).result == "PASS"  # job not deployed
    assert v.check_t2_no_active_runs(make_ctx(make_ws(jobs=(1,)))).result == "PASS"
    busy = make_ctx(make_ws(jobs=(1,), runs=(NS(run_id=9),)))
    assert v.check_t2_no_active_runs(busy).result == "FAIL"


# ---------------------------------------------------------------- runner


def test_run_checks_verify_mode_all_pass():
    w = make_ws(jobs=(1,), completed=[make_run(i) for i in (3, 2, 1)])
    ctx = make_ctx(w, responses={
        "/api/health": Resp(200, {"status": "ok", "python_version": "3.11"}),
        "/api/me": Resp(200, ME_OK),
        "/api/secret-status": Resp(200, SECRET_OK),
    })
    rec = v.run_checks(ctx, teardown=False)
    ids = [c.id for c in rec.checks]
    assert ids == ["V1", "V2", "V3", "V4", "V5", "V6", "V7", "V8"]
    assert rec.outcome == "PASS", rec.checks
    assert rec.secret_leak_matches == 0


def test_run_checks_exception_becomes_fail():
    w = make_ws()

    def boom():
        raise RuntimeError("api down")

    w.apps.list = boom
    rec = v.run_checks(make_ctx(w), teardown=False)
    assert rec.outcome == "FAIL"
    assert any("api down" in c.detail for c in rec.checks)


def test_run_checks_teardown():
    rec = v.run_checks(make_ctx(make_ws(app=make_app(compute="STOPPED"))), teardown=True)
    assert [c.id for c in rec.checks] == ["T1", "T2"] and rec.outcome == "PASS"


def test_main_auth_error_returns_2(monkeypatch, tmp_path):
    def bad_ctx(args, record):
        raise RuntimeError("no auth")

    monkeypatch.setattr(v, "build_context", bad_ctx)
    assert v.main(["--evidence-dir", str(tmp_path)]) == 2
