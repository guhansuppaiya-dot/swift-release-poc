from datetime import datetime


def test_health_ok(client, monkeypatch):
    monkeypatch.setenv("DATABRICKS_APP_NAME", "swift-hello")
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["app_name"] == "swift-hello"
    assert body["python_version"]
    ts = datetime.fromisoformat(body["time_utc"])
    assert ts.utcoffset().total_seconds() == 0


def test_health_has_no_user_or_secret_fields(client, monkeypatch):
    monkeypatch.setenv("DEMO_SECRET", "s3cr3t-value")
    r = client.get("/api/health", headers={"X-Forwarded-Email": "a@b.com"})
    assert set(r.json()) == {"status", "app_name", "python_version", "time_utc"}
    assert "s3cr3t-value" not in r.text
    assert "a@b.com" not in r.text


def test_health_without_app_name(client, monkeypatch):
    monkeypatch.delenv("DATABRICKS_APP_NAME", raising=False)
    assert client.get("/api/health").json()["app_name"] is None
