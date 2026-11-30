"""Secret availability for the app (research R5, FR-014).

The platform injects the secret value into env DEMO_SECRET via the app resource `demo-secret`
(app.yaml `valueFrom`). Only availability is reported - never the value, its length or a hash.
Scope/key *names* come from env so a renamed scope needs no code change.
"""

from __future__ import annotations

import os

from app.models import SecretStatus


def secret_status() -> SecretStatus:
    available = bool((os.environ.get("DEMO_SECRET") or "").strip())
    return SecretStatus(
        available=available,
        scope=os.environ.get("DEMO_SECRET_SCOPE") or "swift-poc",
        key=os.environ.get("DEMO_SECRET_KEY") or "demo-key",
    )
