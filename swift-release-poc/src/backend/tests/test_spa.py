from fastapi.testclient import TestClient


def test_root_serves_index(client):
    r = client.get("/")
    assert r.status_code == 200
    assert "id=root" in r.text


def test_deep_link_falls_back_to_index(client):
    r = client.get("/any/path")
    assert r.status_code == 200
    assert "id=root" in r.text


def test_static_asset_served(client):
    r = client.get("/assets/app.js")
    assert r.status_code == 200
    assert "console.log" in r.text


def test_unknown_api_path_is_json_404(client):
    r = client.get("/api/unknown")
    assert r.status_code == 404
    assert r.json() == {"detail": "Not Found"}


def test_missing_static_dir_returns_503(tmp_path):
    from app.main import create_app

    c = TestClient(create_app(static_dir=tmp_path / "nope"))
    r = c.get("/")
    assert r.status_code == 503
    assert c.get("/api/health").status_code == 200


def test_path_traversal_does_not_escape_static_dir(static_dir):
    from app.main import create_app

    (static_dir.parent / "outside.txt").write_text("SECRET-OUTSIDE")
    c = TestClient(create_app(static_dir=static_dir))
    for p in ("/../outside.txt", "/%2e%2e/outside.txt", "/assets/../../outside.txt"):
        r = c.get(p)
        assert "SECRET-OUTSIDE" not in r.text
