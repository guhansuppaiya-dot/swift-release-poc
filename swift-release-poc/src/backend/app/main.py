"""Swift Release POC 1 + 12 - FastAPI app serving the API and the prebuilt React SPA.

API routes live under /api; every other path serves a file from static/ or falls back to
index.html (SPA deep links). See contracts/openapi.yaml.
"""

from __future__ import annotations

import os
import platform
from datetime import UTC, datetime
from pathlib import Path

from fastapi import APIRouter, FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse

from app.cases.router import router as cases_router
from app.identity import MissingIdentityError, resolve_identity
from app.models import ErrorResponse, HealthStatus, SecretStatus, UserIdentity
from app.secrets_status import secret_status

DEFAULT_STATIC_DIR = Path(__file__).resolve().parent.parent / "static"


def build_api_router() -> APIRouter:
    router = APIRouter(prefix="/api")

    @router.get("/health", response_model=HealthStatus, operation_id="getHealth")
    def health() -> HealthStatus:
        # No user or secret data (FR-011); python_version is AD-03 runtime evidence (R8).
        return HealthStatus(
            app_name=os.environ.get("DATABRICKS_APP_NAME"),
            python_version=platform.python_version(),
            time_utc=datetime.now(UTC).isoformat(),
        )

    @router.get(
        "/me",
        response_model=UserIdentity,
        operation_id="getMe",
        responses={401: {"model": ErrorResponse}},
    )
    def me(request: Request) -> UserIdentity | JSONResponse:
        try:
            return resolve_identity(dict(request.headers))
        except MissingIdentityError:
            return JSONResponse({"detail": "No forwarded user identity"}, status_code=401)

    @router.get("/secret-status", response_model=SecretStatus, operation_id="getSecretStatus")
    def get_secret_status() -> SecretStatus:
        return secret_status()

    # POC 12 mock cases API; must be included before the JSON-404 catch-all below.
    router.include_router(cases_router)

    @router.get("/{rest:path}", include_in_schema=False)
    def api_not_found(rest: str) -> JSONResponse:
        return JSONResponse({"detail": "Not Found"}, status_code=404)

    return router


def create_app(static_dir: Path | None = None) -> FastAPI:
    static_root = (static_dir or DEFAULT_STATIC_DIR).resolve()
    app = FastAPI(title="Swift Release API", version="0.2.0")
    # API routes first so /api/* never falls through to the SPA catch-all below.
    app.include_router(build_api_router())

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa(full_path: str) -> FileResponse:
        index = static_root / "index.html"
        if not index.is_file():
            raise HTTPException(status_code=503, detail="Frontend build not found")
        candidate = (static_root / full_path).resolve()
        if full_path and candidate.is_file() and candidate.is_relative_to(static_root):
            return FileResponse(candidate)
        return FileResponse(index)

    return app


app = create_app()
