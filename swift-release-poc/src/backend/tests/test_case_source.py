"""MockCaseSource rules (data-model.md ReleaseCase, InspectionResult, CasePage, CaseQuery)."""

import uuid
from collections import Counter
from datetime import UTC

import pytest

from app.cases.models import Bucket, CaseQuery, CaseStatus, SortField, SortOrder
from app.cases.source import CASE_NAMESPACE, MockCaseSource


@pytest.fixture(scope="module")
def src():
    return MockCaseSource()


def test_seeded_builds_are_identical(src):
    other = MockCaseSource()
    assert [c.model_dump() for c in other.all_details()] == [
        c.model_dump() for c in src.all_details()
    ]


def test_exactly_500_cases(src):
    assert len(src.all_details()) == 500


def test_distribution_rules(src):
    cases = src.all_details()
    statuses = Counter(c.status for c in cases)
    buckets = Counter(c.bucket for c in cases)
    plants = Counter(c.plant for c in cases)
    assert set(statuses) == set(CaseStatus)
    assert min(statuses.values()) >= 20
    assert set(buckets) == set(Bucket)
    assert min(buckets.values()) >= 50
    assert len(plants) == 6
    assert min(plants.values()) >= 40
    for c in cases:
        assert (c.bucket == Bucket.sqa_review) == (c.status == CaseStatus.sqa_review)


def test_ids_and_formats(src):
    cases = src.all_details()
    lots = [c.inspection_lot for c in cases]
    assert len(set(lots)) == 500
    for c in cases:
        assert c.case_id == uuid.uuid5(CASE_NAMESPACE, c.inspection_lot)
        assert len(c.inspection_lot) == 12 and c.inspection_lot.startswith("89")
        assert c.material.startswith("SKU-") and len(c.material) == 9
        assert c.plant.startswith("PLT-0")
        assert len(c.vendor) <= 60
        assert c.version >= 1
    assert any(c.po_number is None for c in cases)
    assert any(c.sap_batch is None for c in cases)
    assert max(len(c.vendor) for c in cases) > 40  # long names exist (truncation test)


def test_times_are_utc_and_ordered(src):
    for c in src.all_details():
        assert c.created_at.tzinfo is not None and c.created_at.utcoffset() == UTC.utcoffset(None)
        assert c.updated_at >= c.created_at


def test_results_rules(src):
    for c in src.all_details():
        assert 3 <= len(c.results) <= 8
        for r in c.results:
            ok = (r.lower_limit is None or r.value >= r.lower_limit) and (
                r.upper_limit is None or r.value <= r.upper_limit
            )
            assert r.passed == ok
        if c.status in (CaseStatus.posting_failed, CaseStatus.rejected):
            assert any(not r.passed for r in c.results)


def test_list_filters_sort_and_clamp(src):
    page = src.list(CaseQuery(status=CaseStatus.posted, page_size=25))
    assert all(c.status == CaseStatus.posted for c in page.items)
    assert page.total == sum(1 for c in src.all_details() if c.status == CaseStatus.posted)
    asc = src.list(CaseQuery(sort=SortField.material, order=SortOrder.asc, page_size=100))
    mats = [c.material for c in asc.items]
    assert mats == sorted(mats)
    last = src.list(CaseQuery(page=999, page_size=100))
    assert last.page == 5 and len(last.items) == 100
    empty = src.list(CaseQuery(q="no-such-thing"))
    assert empty.total == 0 and empty.page == 1 and empty.items == []


def test_get_unknown_returns_none(src):
    assert src.get(uuid.UUID(int=0)) is None
