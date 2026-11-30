"""CaseSource adapter (AD-21) and the seeded in-memory MockCaseSource (research R6).

All values are synthetic and fictitious (Principle II). POC 2 replaces MockCaseSource with a
Lakebase-backed source with the same Protocol; the API and pages do not change.
"""

from __future__ import annotations

import random
import string
import uuid
from datetime import UTC, datetime, timedelta
from functools import cache
from typing import Protocol

from app.cases.models import (
    Bucket,
    CaseDetail,
    CaseFacets,
    CasePage,
    CaseQuery,
    CaseStatus,
    CaseSummary,
    InspectionResult,
    ReleaseCase,
    SortField,
    SortOrder,
    StatusCount,
)

SEED = 20261130
CASE_COUNT = 500
REFERENCE_DATE = datetime(2026, 11, 30, tzinfo=UTC)
CASE_NAMESPACE = uuid.uuid5(uuid.NAMESPACE_URL, "https://swift-release.example/inspection-lot")

STATE_ORDER = list(CaseStatus)
# Minimum cases per status (sqa_review >= 50 so the sqa_review bucket has >= 50 cases).
MIN_PER_STATUS = {s: 20 for s in CaseStatus} | {CaseStatus.sqa_review: 55}
STATUS_WEIGHTS = {
    CaseStatus.awaiting_decision: 30,
    CaseStatus.sqa_review: 8,
    CaseStatus.awaiting_signature: 12,
    CaseStatus.posting: 6,
    CaseStatus.posted: 30,
    CaseStatus.posting_failed: 5,
    CaseStatus.rejected: 9,
}
PLANTS = [f"PLT-0{i}" for i in range(1, 7)]
VENDORS = [
    "Northwind Botanicals",
    "Bluebell Aromatics",
    "Cedar Ridge Chemicals",
    "Fictive Pigments Ltd",
    "Harbor Lane Packaging",
    "Juniper Essence Co",
    "Lakeshore Emulsions",
    "Meadowbrook Extracts",
    "Northstar Glassworks",
    "Orchid Valley Oils",
    "Pinecrest Polymers",
    "Quillfeather Labs",
    "Riverbend Fragrance House",
    "Silverleaf Minerals",
    "Tidewater Surfactants",
    "Umberfield Colourants",
    "Violet Hill Ingredients",
    "Willowmere Specialty Waxes",
    "Xanadu Sample Supplies",
    "Yellowstone Fictional Botanicals",
    "Zephyr Cosmetic Bases",
    "Amberline Contract Fillers",
    "Brightwater Formulation Services",
    "The Entirely Fictitious Cosmetic Raw Materials Company Ltd",
    "Consolidated Imaginary Pigment and Pearlescent Suppliers",
]
# (characteristic, unit, lower, upper, value range low, value range high, decimals)
CHARACTERISTICS = [
    ("pH", "pH", 5.0, 7.0, 4.0, 8.0, 2),
    ("Viscosity", "mPa·s", 1500.0, 3500.0, 1000.0, 4000.0, 0),
    ("Specific gravity", "g/mL", 0.95, 1.05, 0.9, 1.1, 3),
    ("Colour (ΔE)", "ΔE", None, 2.0, 0.0, 3.0, 2),
    ("Odour score", "score", 7.0, None, 5.0, 10.0, 1),
    ("Total microbial count", "CFU/g", None, 100.0, 0.0, 200.0, 0),
    ("Fill weight", "g", 49.5, 51.5, 48.5, 52.5, 2),
    ("Preservative content", "%", 0.4, 0.8, 0.2, 1.0, 3),
]
MOSTLY_PASS_FAIL_RATE = 0.04


def _passes(lower: float | None, upper: float | None, value: float) -> bool:
    return (lower is None or value >= lower) and (upper is None or value <= upper)


def _result(rng: random.Random, spec: tuple, fail: bool) -> InspectionResult:
    name, unit, lower, upper, lo, hi, dec = spec
    for _ in range(100):
        value = round(rng.uniform(lo, hi), dec)
        if _passes(lower, upper, value) != fail:
            break
    return InspectionResult(
        characteristic=name,
        lower_limit=lower,
        upper_limit=upper,
        value=value,
        unit=unit,
        passed=_passes(lower, upper, value),
    )


def _statuses(rng: random.Random) -> list[CaseStatus]:
    out = [s for s, n in MIN_PER_STATUS.items() for _ in range(n)]
    out += rng.choices(
        list(STATUS_WEIGHTS), weights=list(STATUS_WEIGHTS.values()), k=CASE_COUNT - len(out)
    )
    rng.shuffle(out)
    return out


def build_cases(seed: int = SEED) -> list[CaseDetail]:
    rng = random.Random(seed)  # noqa: S311 - synthetic test data, not crypto
    lots: set[str] = set()
    cases: list[CaseDetail] = []
    for status in _statuses(rng):
        lot = f"89{rng.randrange(10**10):010d}"
        while lot in lots:
            lot = f"89{rng.randrange(10**10):010d}"
        lots.add(lot)
        if status == CaseStatus.sqa_review:
            bucket = Bucket.sqa_review
        else:
            bucket = rng.choices([Bucket.release, Bucket.exception], weights=[65, 35])[0]
        created = REFERENCE_DATE - timedelta(seconds=rng.randrange(90 * 24 * 3600))
        updated = created + timedelta(
            seconds=rng.randrange(int((REFERENCE_DATE - created).total_seconds()) + 1)
        )
        specs = rng.sample(CHARACTERISTICS, rng.randint(3, 8))
        must_fail = status in (CaseStatus.posting_failed, CaseStatus.rejected)
        fail_idx = rng.randrange(len(specs)) if must_fail else -1
        results = [
            _result(rng, spec, i == fail_idx or rng.random() < MOSTLY_PASS_FAIL_RATE)
            for i, spec in enumerate(specs)
        ]
        cases.append(
            CaseDetail(
                case_id=uuid.uuid5(CASE_NAMESPACE, lot),
                inspection_lot=lot,
                material=f"SKU-{rng.randrange(10**5):05d}",
                vendor=rng.choice(VENDORS),
                plant=rng.choice(PLANTS),
                po_number=None if rng.random() < 0.05 else f"45{rng.randrange(10**8):08d}",
                sap_batch=None
                if rng.random() < 0.05
                else "".join(rng.choices(string.ascii_uppercase + string.digits, k=10)),
                bucket=bucket,
                status=status,
                version=rng.randint(1, 5),
                created_at=created,
                updated_at=updated,
                results=results,
            )
        )
    return cases


class CaseSource(Protocol):
    def list(self, query: CaseQuery) -> CasePage: ...
    def summary(self) -> CaseSummary: ...
    def facets(self) -> CaseFacets: ...
    def get(self, case_id: uuid.UUID) -> CaseDetail | None: ...


def _sort_key(field: SortField):
    if field == SortField.status:
        return lambda c: (STATE_ORDER.index(c.status), c.inspection_lot)
    if field == SortField.bucket:
        return lambda c: (list(Bucket).index(c.bucket), c.inspection_lot)

    def key(c: ReleaseCase):
        v = getattr(c, field.value)
        return (v is None, v if v is not None else "", c.inspection_lot)

    return key


class MockCaseSource:
    """500 seeded synthetic cases held in memory; filter/sort/page in Python."""

    def __init__(self, seed: int = SEED) -> None:
        self._cases = build_cases(seed)
        self._by_id = {c.case_id: c for c in self._cases}

    def all_details(self) -> list[CaseDetail]:
        return list(self._cases)

    def list(self, query: CaseQuery) -> CasePage:
        rows = self._cases
        if query.status:
            rows = [c for c in rows if c.status == query.status]
        if query.bucket:
            rows = [c for c in rows if c.bucket == query.bucket]
        if query.plant:
            rows = [c for c in rows if c.plant == query.plant]
        if query.vendor:
            rows = [c for c in rows if c.vendor == query.vendor]
        if query.q:
            q = query.q.casefold()
            rows = [
                c
                for c in rows
                if q in c.inspection_lot.casefold()
                or q in c.material.casefold()
                or q in (c.po_number or "").casefold()
            ]
        key = _sort_key(query.sort)
        if query.order == SortOrder.asc:
            rows = sorted(rows, key=key)
        else:
            # Nulls stay last in both directions.
            present = [c for c in rows if key(c)[0] is not True]
            missing = [c for c in rows if key(c)[0] is True]
            rows = sorted(present, key=key, reverse=True) + sorted(missing, key=key)
        size = int(query.page_size)
        last_page = max(1, -(-len(rows) // size))
        page = min(query.page, last_page)
        items = [
            ReleaseCase(**c.model_dump(exclude={"results"}))
            for c in rows[(page - 1) * size : page * size]
        ]
        return CasePage(items=items, total=len(rows), page=page, page_size=size)

    def summary(self) -> CaseSummary:
        counts = {s: 0 for s in STATE_ORDER}
        for c in self._cases:
            counts[c.status] += 1
        return CaseSummary(
            total=len(self._cases),
            by_status=[StatusCount(status=s, count=n) for s, n in counts.items()],
        )

    def facets(self) -> CaseFacets:
        return CaseFacets(
            plants=sorted({c.plant for c in self._cases}),
            vendors=sorted({c.vendor for c in self._cases}),
            statuses=STATE_ORDER,
            buckets=list(Bucket),
        )

    def get(self, case_id: uuid.UUID) -> CaseDetail | None:
        return self._by_id.get(case_id)


@cache
def get_case_source() -> CaseSource:
    """FastAPI dependency returning the singleton source; tests override it."""
    return MockCaseSource()
