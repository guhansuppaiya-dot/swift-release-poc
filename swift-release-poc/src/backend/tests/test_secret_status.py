import logging

SECRET = "synthetic-value-123"


def test_available_when_env_set(client, monkeypatch, caplog):
    caplog.set_level(logging.DEBUG)
    monkeypatch.setenv("DEMO_SECRET", SECRET)
    r = client.get("/api/secret-status")
    assert r.status_code == 200
    assert r.json() == {"available": True, "scope": "swift-poc", "key": "demo-key"}
    assert SECRET not in r.text
    assert SECRET not in caplog.text


def test_unavailable_when_unset(client, monkeypatch):
    monkeypatch.delenv("DEMO_SECRET", raising=False)
    assert client.get("/api/secret-status").json()["available"] is False


def test_unavailable_when_blank(client, monkeypatch):
    monkeypatch.setenv("DEMO_SECRET", "   ")
    assert client.get("/api/secret-status").json()["available"] is False


def test_scope_and_key_names_from_env(client, monkeypatch):
    monkeypatch.setenv("DEMO_SECRET", SECRET)
    monkeypatch.setenv("DEMO_SECRET_SCOPE", "other-scope")
    monkeypatch.setenv("DEMO_SECRET_KEY", "other-key")
    body = client.get("/api/secret-status").json()
    assert body == {"available": True, "scope": "other-scope", "key": "other-key"}


def test_response_has_exactly_three_fields(client, monkeypatch):
    monkeypatch.setenv("DEMO_SECRET", SECRET)
    assert set(client.get("/api/secret-status").json()) == {"available", "scope", "key"}
