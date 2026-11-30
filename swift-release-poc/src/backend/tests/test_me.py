from types import SimpleNamespace as NS

import pytest

from app import identity

HEADERS = {
    "X-Forwarded-Email": "guhan@example.com",
    "X-Forwarded-Preferred-Username": "Guhan S",
    "X-Forwarded-User": "12345@7405614359250134",
    "X-Forwarded-Access-Token": "user-token-abc",
}


class FakeWorkspaceClient:
    """Records how it was built; returns configurable groups from current_user.me()."""

    instances: list = []
    groups: list[str] = []
    display_name: str | None = "SDK Name"
    fail: bool = False

    def __init__(self, config=None, **kwargs):
        assert not kwargs, "client must be built from an explicit Config only"
        self.config = config
        FakeWorkspaceClient.instances.append(self)
        self.current_user = NS(me=self._me)

    def _me(self):
        if FakeWorkspaceClient.fail:
            raise RuntimeError("SCIM unavailable")
        return NS(
            display_name=FakeWorkspaceClient.display_name,
            groups=[NS(display=g) for g in FakeWorkspaceClient.groups] + [NS(display=None)],
        )


class FakeConfig:
    def __init__(self, host, token, auth_type):
        self.host, self.token, self.auth_type = host, token, auth_type


RealConfig = identity.Config


@pytest.fixture(autouse=True)
def fake_sdk(monkeypatch):
    monkeypatch.setattr(identity, "Config", FakeConfig)
    FakeWorkspaceClient.instances = []
    FakeWorkspaceClient.groups = ["users", "elc-group", "users"]
    FakeWorkspaceClient.display_name = "SDK Name"
    FakeWorkspaceClient.fail = False
    monkeypatch.setattr(identity, "WorkspaceClient", FakeWorkspaceClient)
    monkeypatch.setenv("DATABRICKS_HOST", "adb-7405614359250134.14.azuredatabricks.net")
    # App service-principal credentials are present in the Apps runtime; they must NOT be used.
    monkeypatch.setenv("DATABRICKS_CLIENT_ID", "sp-client-id")
    monkeypatch.setenv("DATABRICKS_CLIENT_SECRET", "sp-client-secret")


def test_missing_email_is_401(client):
    r = client.get("/api/me", headers={"X-Forwarded-Access-Token": "t"})
    assert r.status_code == 401
    assert r.json() == {"detail": "No forwarded user identity"}
    assert FakeWorkspaceClient.instances == []


def test_full_identity_with_groups(client):
    r = client.get("/api/me", headers=HEADERS)
    assert r.status_code == 200
    body = r.json()
    assert body == {
        "display_name": "Guhan S",
        "email": "guhan@example.com",
        "user_id": "12345@7405614359250134",
        "groups": ["elc-group", "users"],  # sorted, de-duplicated, None dropped
        "groups_status": "ok",
        "identity_source": "forwarded-user",
    }


def test_sdk_client_uses_only_forwarded_user_token(client, monkeypatch):
    monkeypatch.setattr(identity, "Config", RealConfig)  # prove real SDK auth behaviour
    client.get("/api/me", headers=HEADERS)
    (w,) = FakeWorkspaceClient.instances
    cfg = w.config
    assert cfg.token == "user-token-abc"
    assert cfg.auth_type == "pat"
    # SP env vars may be loaded into Config, but the only credential sent is the user's token.
    assert cfg.authenticate() == {"Authorization": "Bearer user-token-abc"}
    # DATABRICKS_HOST without scheme is normalised (U1)
    assert cfg.host == "https://adb-7405614359250134.14.azuredatabricks.net"


@pytest.mark.parametrize(
    "raw,expected",
    [
        ("https://adb-1.azuredatabricks.net/", "https://adb-1.azuredatabricks.net"),
        ("adb-1.azuredatabricks.net", "https://adb-1.azuredatabricks.net"),
        ("  ", None),
    ],
)
def test_workspace_host_normalisation(monkeypatch, raw, expected):
    monkeypatch.setenv("DATABRICKS_HOST", raw)
    assert identity.workspace_host() == expected


def test_display_name_falls_back_to_sdk_then_email(client):
    h = {k: v for k, v in HEADERS.items() if k != "X-Forwarded-Preferred-Username"}
    assert client.get("/api/me", headers=h).json()["display_name"] == "SDK Name"
    FakeWorkspaceClient.display_name = None
    assert client.get("/api/me", headers=h).json()["display_name"] == "guhan@example.com"


def test_no_user_token_means_groups_unavailable(client):
    h = {k: v for k, v in HEADERS.items() if k != "X-Forwarded-Access-Token"}
    body = client.get("/api/me", headers=h).json()
    assert body["groups_status"] == "unavailable"
    assert body["groups"] == []
    assert body["email"] == "guhan@example.com"
    assert FakeWorkspaceClient.instances == []  # never falls back to the SP


def test_sdk_error_means_groups_unavailable(client, caplog):
    FakeWorkspaceClient.fail = True
    body = client.get("/api/me", headers=HEADERS).json()
    assert body["groups_status"] == "unavailable"
    assert body["display_name"] == "Guhan S"
    assert "user-token-abc" not in caplog.text


def test_missing_host_means_groups_unavailable(client, monkeypatch):
    monkeypatch.delenv("DATABRICKS_HOST")
    assert client.get("/api/me", headers=HEADERS).json()["groups_status"] == "unavailable"


def test_many_groups_all_returned(client):
    FakeWorkspaceClient.groups = [f"g{i:02d}" for i in range(60)]
    assert len(client.get("/api/me", headers=HEADERS).json()["groups"]) == 60


def test_logs_never_contain_token_or_full_email(client, caplog):
    caplog.set_level("INFO")
    client.get("/api/me", headers=HEADERS)
    assert "user-token-abc" not in caplog.text
    assert "guhan@example.com" not in caplog.text
