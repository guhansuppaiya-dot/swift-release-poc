"""API response models (data-model.md, contracts/openapi.yaml)."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict


class HealthStatus(BaseModel):
    """data-model.md HealthStatus - no user or secret data (FR-011)."""

    status: Literal["ok"] = "ok"
    app_name: str | None = None
    python_version: str
    time_utc: str


class UserIdentity(BaseModel):
    """data-model.md UserIdentity - always the forwarded user, never the app SP (FR-009)."""

    display_name: str
    email: str
    user_id: str | None = None
    groups: list[str]
    groups_status: Literal["ok", "unavailable"]
    identity_source: Literal["forwarded-user"] = "forwarded-user"


class SecretStatus(BaseModel):
    """data-model.md SecretStatus - availability only, never the value (FR-014)."""

    model_config = ConfigDict(extra="forbid")

    available: bool
    scope: Literal["swift-poc"] = "swift-poc"
    key: Literal["demo-key"] = "demo-key"


class ErrorResponse(BaseModel):
    detail: str
