"""Cases API models (specs/002-frontend-foundation/data-model.md, contracts/openapi-cases.yaml)."""

from __future__ import annotations

import uuid
from datetime import datetime
from enum import IntEnum, StrEnum
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class CaseStatus(StrEnum):
    """User-visible release-case states, in state-machine order."""

    awaiting_decision = "awaiting_decision"
    sqa_review = "sqa_review"
    awaiting_signature = "awaiting_signature"
    posting = "posting"
    posted = "posted"
    posting_failed = "posting_failed"
    rejected = "rejected"


class Bucket(StrEnum):
    release = "release"
    exception = "exception"
    sqa_review = "sqa_review"


class Decision(StrEnum):
    approve = "approve"
    reject = "reject"
    sqa_review = "sqa_review"


class SortField(StrEnum):
    inspection_lot = "inspection_lot"
    material = "material"
    vendor = "vendor"
    plant = "plant"
    po_number = "po_number"
    sap_batch = "sap_batch"
    bucket = "bucket"
    status = "status"
    created_at = "created_at"


class SortOrder(StrEnum):
    asc = "asc"
    desc = "desc"


class PageSize(IntEnum):
    small = 25
    medium = 50
    large = 100


class ReleaseCase(BaseModel):
    case_id: uuid.UUID
    inspection_lot: str
    material: str
    vendor: str
    plant: str
    po_number: str | None = None
    sap_batch: str | None = None
    bucket: Bucket
    status: CaseStatus
    version: int = Field(ge=1)
    created_at: datetime
    updated_at: datetime


class InspectionResult(BaseModel):
    characteristic: str
    lower_limit: float | None = None
    upper_limit: float | None = None
    value: float
    unit: str
    passed: bool


class CaseDetail(ReleaseCase):
    results: list[InspectionResult]


class CaseQuery(BaseModel):
    """List request; also the worklist URL search params (frontend)."""

    page: int = Field(default=1, ge=1)
    page_size: PageSize = PageSize.medium
    sort: SortField = SortField.created_at
    order: SortOrder = SortOrder.desc
    status: CaseStatus | None = None
    bucket: Bucket | None = None
    plant: str | None = Field(default=None, max_length=20)
    vendor: str | None = Field(default=None, max_length=80)
    q: str | None = Field(default=None, min_length=1, max_length=50)


class CasePage(BaseModel):
    items: list[ReleaseCase]
    total: int
    page: int
    page_size: int


class StatusCount(BaseModel):
    status: CaseStatus
    count: int


class CaseSummary(BaseModel):
    total: int
    by_status: list[StatusCount]


class CaseFacets(BaseModel):
    plants: list[str]
    vendors: list[str]
    statuses: list[CaseStatus]
    buckets: list[Bucket]


REASON_MIN = 10
REASON_MAX = 1000


class DecisionRequest(BaseModel):
    """Validated, never stored (research R7)."""

    model_config = ConfigDict(extra="forbid")

    decision: Decision
    reason: str | None = Field(default=None, max_length=REASON_MAX)
    version: int = Field(ge=1)

    @model_validator(mode="after")
    def _reason_rules(self) -> DecisionRequest:
        reason = (self.reason or "").strip()
        self.reason = reason or None
        if self.decision in (Decision.reject, Decision.sqa_review) and not (
            REASON_MIN <= len(reason) <= REASON_MAX
        ):
            raise ValueError(
                f"reason must be {REASON_MIN}-{REASON_MAX} characters for {self.decision.value}"
            )
        return self


class DecisionAck(BaseModel):
    case_id: uuid.UUID
    inspection_lot: str
    decision: Decision
    received_at_utc: datetime
    preview: Literal[True] = True


class VersionConflict(BaseModel):
    detail: str = "Case has changed; refresh to continue"
    current_version: int
