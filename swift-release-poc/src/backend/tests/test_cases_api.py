"""Cases API contract (contracts/openapi-cases.yaml, data-model.md)."""

import uuid

import pytest

from app.cases.models import CaseStatus, SortField
from app.cases.source import get_case_source

STATE_ORDER = [s.value for s in CaseStatus]


@pytest.fixture(scope="module")
def src():
    return get_case_source()


def first_case(client, **params):
    return client.get("/api/cases", params={"page_size": 25, **params}).json()["items"][0]


# --- listCases paging -------------------------------------------------------------------------


def test_list_defaults(client):
    body = client.get("/api/cases").json()
    assert body["page"] == 1 and body["page_size"] == 50 and body["total"] == 500
    assert len(body["items"]) == 50
    created = [i["created_at"] for i in body["items"]]
    assert created == sorted(created, reverse=True)  # default sort created_at desc


@pytest.mark.parametrize("size", [25, 50, 100])
def test_page_sizes(client, size):
    body = client.get("/api/cases", params={"page_size": size}).json()
    assert body["page_size"] == size and len(body["items"]) == size


@pytest.mark.parametrize("size", [0, 10, 51, "abc"])
def test_bad_page_size_422(client, size):
    assert client.get("/api/cases", params={"page_size": size}).status_code == 422


def test_page_zero_422(client):
    assert client.get("/api/cases", params={"page": 0}).status_code == 422


def test_page_clamps_past_end(client):
    body = client.get("/api/cases", params={"page": 999, "page_size": 100}).json()
    assert body["page"] == 5 and len(body["items"]) == 100


def test_total_after_filters_and_last_partial_page(client):
    posted = client.get("/api/cases", params={"status": "posted", "page_size": 25}).json()
    n = posted["total"]
    last = -(-n // 25)
    body = client.get(
        "/api/cases", params={"status": "posted", "page_size": 25, "page": last}
    ).json()
    assert body["page"] == last and len(body["items"]) == n - 25 * (last - 1)


# --- listCases sort and filters -------------------------------------------------------------


def _key(v):
    return (v is None, v)


@pytest.mark.parametrize("field", [f.value for f in SortField])
def test_sort_both_ways(client, field):
    asc = client.get("/api/cases", params={"sort": field, "order": "asc", "page_size": 100})
    desc = client.get("/api/cases", params={"sort": field, "order": "desc", "page_size": 100})
    a = [i[field] for i in asc.json()["items"]]
    d = [i[field] for i in desc.json()["items"]]
    if field == "status":
        a = [STATE_ORDER.index(x) for x in a]
        d = [STATE_ORDER.index(x) for x in d]
    assert [_key(x) for x in a] == sorted(_key(x) for x in a)
    non_null = [x for x in d if x is not None]
    assert non_null == sorted(non_null, reverse=True)


def test_bad_sort_422(client):
    assert client.get("/api/cases", params={"sort": "secret"}).status_code == 422
    assert client.get("/api/cases", params={"order": "up"}).status_code == 422


@pytest.mark.parametrize(
    ("param", "value"),
    [("status", "sqa_review"), ("bucket", "exception"), ("plant", "PLT-03")],
)
def test_exact_filters(client, src, param, value):
    body = client.get("/api/cases", params={param: value, "page_size": 100}).json()
    expected = sum(
        1
        for c in src.all_details()
        if str(
            getattr(c, param).value if hasattr(getattr(c, param), "value") else getattr(c, param)
        )
        == value
    )
    assert body["total"] == expected > 0
    assert all(i[param] == value for i in body["items"])


def test_vendor_filter(client, src):
    vendor = src.all_details()[0].vendor
    body = client.get("/api/cases", params={"vendor": vendor, "page_size": 100}).json()
    assert body["total"] > 0 and all(i["vendor"] == vendor for i in body["items"])


def test_q_is_case_insensitive_over_lot_material_po(client, src):
    case = next(c for c in src.all_details() if c.po_number)
    for q in (case.inspection_lot[-6:], case.material.lower(), case.po_number):
        items = client.get("/api/cases", params={"q": q, "page_size": 100}).json()["items"]
        assert case.inspection_lot in [i["inspection_lot"] for i in items]


@pytest.mark.parametrize("q", ["", "x" * 51])
def test_q_length_422(client, q):
    assert client.get("/api/cases", params={"q": q}).status_code == 422


def test_bad_enum_filters_422(client):
    assert client.get("/api/cases", params={"status": "bogus"}).status_code == 422
    assert client.get("/api/cases", params={"bucket": "bogus"}).status_code == 422


# --- summary and facets --------------------------------------------------------------------


def test_summary_matches_list(client):
    body = client.get("/api/cases/summary").json()
    assert [s["status"] for s in body["by_status"]] == STATE_ORDER
    assert body["total"] == 500 == sum(s["count"] for s in body["by_status"])
    for s in body["by_status"]:
        listed = client.get("/api/cases", params={"status": s["status"]}).json()["total"]
        assert listed == s["count"]


def test_facets(client):
    body = client.get("/api/cases/facets").json()
    assert body["plants"] == sorted(set(body["plants"])) and len(body["plants"]) == 6
    assert body["vendors"] == sorted(set(body["vendors"]))
    assert body["statuses"] == STATE_ORDER
    assert body["buckets"] == ["release", "exception", "sqa_review"]


# --- getCase -----------------------------------------------------------------------------


def test_get_case(client):
    row = first_case(client)
    body = client.get(f"/api/cases/{row['case_id']}").json()
    assert body["inspection_lot"] == row["inspection_lot"]
    assert 3 <= len(body["results"]) <= 8


def test_get_case_404(client):
    r = client.get(f"/api/cases/{uuid.UUID(int=0)}")
    assert r.status_code == 404 and r.json() == {"detail": "Case not found"}


def test_get_case_bad_uuid_422(client):
    assert client.get("/api/cases/not-a-uuid").status_code == 422


# --- submitDecision ------------------------------------------------------------------------


def post(client, case, **body):
    return client.post(f"/api/cases/{case['case_id']}/decision", json=body)


def test_decision_approve_202_preview_and_no_state_change(client):
    case = first_case(client)
    r = post(client, case, decision="approve", version=case["version"])
    assert r.status_code == 202
    ack = r.json()
    assert ack["preview"] is True and ack["decision"] == "approve"
    assert ack["case_id"] == case["case_id"] and ack["inspection_lot"] == case["inspection_lot"]
    assert ack["received_at_utc"]
    after = client.get(f"/api/cases/{case['case_id']}").json()
    assert after["status"] == case["status"] and after["version"] == case["version"]


@pytest.mark.parametrize("decision", ["reject", "sqa_review"])
def test_reason_required_for_reject_and_sqa(client, decision):
    case = first_case(client)
    for reason in (None, "", "   short  ", "too short"):
        assert (
            post(
                client, case, decision=decision, reason=reason, version=case["version"]
            ).status_code
            == 422
        )
    ok = post(
        client, case, decision=decision, reason="  Out of spec viscosity  ", version=case["version"]
    )
    assert ok.status_code == 202


def test_reason_too_long_422(client):
    case = first_case(client)
    r = post(client, case, decision="approve", reason="x" * 1001, version=case["version"])
    assert r.status_code == 422


def test_missing_decision_422(client):
    case = first_case(client)
    assert post(client, case, version=case["version"]).status_code == 422
    assert post(client, case, decision="maybe", version=case["version"]).status_code == 422


def test_decision_404(client):
    r = client.post(
        f"/api/cases/{uuid.UUID(int=0)}/decision", json={"decision": "approve", "version": 1}
    )
    assert r.status_code == 404


def test_decision_409_stale_version(client):
    case = first_case(client)
    r = post(client, case, decision="approve", version=case["version"] + 1)
    assert r.status_code == 409
    assert r.json() == {
        "detail": "Case has changed; refresh to continue",
        "current_version": case["version"],
    }


# --- OpenAPI and adapter override --------------------------------------------------------


def test_openapi_operation_ids(client):
    ops = {
        op["operationId"]
        for path in client.get("/openapi.json").json()["paths"].values()
        for op in path.values()
    }
    assert {
        "listCases",
        "getCaseSummary",
        "getCaseFacets",
        "getCase",
        "submitDecision",
        "getHealth",
        "getMe",
        "getSecretStatus",
    } <= ops


def test_source_override(client):
    from app.cases.models import CaseFacets

    class Fake:
        def facets(self):
            return CaseFacets(plants=["P"], vendors=["V"], statuses=[], buckets=[])

    client.app.dependency_overrides[get_case_source] = lambda: Fake()
    try:
        assert client.get("/api/cases/facets").json()["plants"] == ["P"]
    finally:
        client.app.dependency_overrides.clear()


def test_unknown_api_path_still_json_404(client):
    r = client.get("/api/cases-nope")
    assert r.status_code == 404 and r.json() == {"detail": "Not Found"}
