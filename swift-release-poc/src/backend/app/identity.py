"""Signed-in user identity from Databricks Apps forwarded headers (research R3).

Name/email come from platform-set X-Forwarded-* headers. Groups are read with the *user's own*
token (X-Forwarded-Access-Token, on-behalf-of user authorisation via user_api_scopes). The SDK
client is built with explicit token auth so the app service principal's credentials, which are
also present in the Apps environment, are never used. There is no fallback to the SP identity.
"""

from __future__ import annotations

import logging
import os

from databricks.sdk import WorkspaceClient
from databricks.sdk.core import Config

from app.models import UserIdentity

log = logging.getLogger(__name__)


class MissingIdentityError(Exception):
    """Request carries no forwarded user identity (FR-010)."""


def workspace_host() -> str | None:
    host = (os.environ.get("DATABRICKS_HOST") or "").strip().rstrip("/")
    if not host:
        return None
    if not host.startswith(("https://", "http://")):
        host = f"https://{host}"
    return host


def user_client(token: str, host: str) -> WorkspaceClient:
    return WorkspaceClient(config=Config(host=host, token=token, auth_type="pat"))


def lookup_groups(token: str | None) -> tuple[list[str], str | None, bool]:
    """Return (groups, sdk_display_name, ok) using only the forwarded user token."""
    host = workspace_host()
    if not token or not host:
        return [], None, False
    try:
        me = user_client(token, host).current_user.me()
    except Exception as e:  # SCIM/scope/network problems -> groups unavailable, not an error
        log.warning("group lookup failed: %s", type(e).__name__)
        return [], None, False
    groups = sorted({g.display for g in (me.groups or []) if g.display})
    return groups, me.display_name, True


def resolve_identity(headers: dict[str, str]) -> UserIdentity:
    h = {k.lower(): v for k, v in headers.items()}
    email = (h.get("x-forwarded-email") or "").strip()
    if not email:
        raise MissingIdentityError
    groups, sdk_name, ok = lookup_groups(h.get("x-forwarded-access-token"))
    display_name = (h.get("x-forwarded-preferred-username") or "").strip() or sdk_name or email
    domain = email.split("@", 1)[-1]
    log.info(
        "identity resolved domain=%s groups=%d status=%s",
        domain,
        len(groups),
        "ok" if ok else "unavailable",
    )
    return UserIdentity(
        display_name=display_name,
        email=email,
        user_id=h.get("x-forwarded-user"),
        groups=groups,
        groups_status="ok" if ok else "unavailable",
    )
