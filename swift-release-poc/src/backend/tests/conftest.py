import pytest
from fastapi.testclient import TestClient


@pytest.fixture
def static_dir(tmp_path):
    (tmp_path / "index.html").write_text("<!doctype html><div id=root></div>")
    (tmp_path / "assets").mkdir()
    (tmp_path / "assets" / "app.js").write_text("console.log('x')")
    return tmp_path


@pytest.fixture
def client(static_dir):
    from app.main import create_app

    return TestClient(create_app(static_dir=static_dir))
