"""Mock cases API (contracts/openapi-cases.yaml). Nothing is persisted (research R7)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from fastapi.responses import JSONResponse

from app.cases.models import (
    Bucket,
    CaseDetail,
    CaseFacets,
    CasePage,
    CaseQuery,
    CaseStatus,
    CaseSummary,
    DecisionAck,
    DecisionRequest,
    PageSize,
    SortField,
    SortOrder,
    VersionConflict,
)
from app.cases.source import CaseSource, get_case_source
from app.models import ErrorResponse

router = APIRouter(prefix="/cases", tags=["cases"])
Source = Annotated[CaseSource, Depends(get_case_source)]
NOT_FOUND = {"detail": "Case not found"}


@router.get("", response_model=CasePage, operation_id="listCases")
def list_cases(
    source: Source,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: PageSize = PageSize.medium,
    sort: SortField = SortField.created_at,
    order: SortOrder = SortOrder.desc,
    status: CaseStatus | None = None,
    bucket: Bucket | None = None,
    plant: Annotated[str | None, Query(max_length=20)] = None,
    vendor: Annotated[str | None, Query(max_length=80)] = None,
    q: Annotated[str | None, Query(min_length=1, max_length=50)] = None,
) -> CasePage:
    return source.list(
        CaseQuery(
            page=page,
            page_size=page_size,
            sort=sort,
            order=order,
            status=status,
            bucket=bucket,
            plant=plant,
            vendor=vendor,
            q=q,
        )
    )


# summary/facets are declared before /{case_id} so they are not parsed as ids.
@router.get("/summary", response_model=CaseSummary, operation_id="getCaseSummary")
def get_case_summary(source: Source) -> CaseSummary:
    return source.summary()


@router.get("/facets", response_model=CaseFacets, operation_id="getCaseFacets")
def get_case_facets(source: Source) -> CaseFacets:
    return source.facets()


@router.get(
    "/{case_id}",
    response_model=CaseDetail,
    operation_id="getCase",
    responses={404: {"model": ErrorResponse}},
)
def get_case(case_id: uuid.UUID, source: Source) -> CaseDetail | JSONResponse:
    case = source.get(case_id)
    if case is None:
        return JSONResponse(NOT_FOUND, status_code=404)
    return case


@router.post(
    "/{case_id}/decision",
    response_model=DecisionAck,
    status_code=202,
    operation_id="submitDecision",
    responses={404: {"model": ErrorResponse}, 409: {"model": VersionConflict}},
)
def submit_decision(
    case_id: uuid.UUID, body: DecisionRequest, source: Source
) -> DecisionAck | JSONResponse:
    case = source.get(case_id)
    if case is None:
        return JSONResponse(NOT_FOUND, status_code=404)
    if body.version != case.version:
        return JSONResponse(
            VersionConflict(current_version=case.version).model_dump(), status_code=409
        )
    # Preview only: validated and acknowledged, nothing stored, state unchanged (FR-017).
    return DecisionAck(
        case_id=case.case_id,
        inspection_lot=case.inspection_lot,
        decision=body.decision,
        received_at_utc=datetime.now(UTC),
    )
