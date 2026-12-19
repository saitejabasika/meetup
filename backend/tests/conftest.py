"""Each test gets an empty temporary workspace, synthetic examples and no network."""

import httpx
import pytest
from fastapi.testclient import TestClient

from backend import db
from backend.app import app


@pytest.fixture(autouse=True)
def isolated(tmp_path, monkeypatch):
    monkeypatch.setattr(db, "DB", tmp_path / "workspace.sqlite")
    for name in (
        "GROQ_API_KEY",
        "GUEST_GROQ_API_KEY",
        "GUEST_HINDSIGHT_API_KEY",
        "HINDSIGHT_API_KEY",
        "HINDSIGHT_URL",
        "DATABASE_URL",
        "VERCEL",
        "PRELUDE_HOSTED",
        "PRELUDE_PASSWORD",
    ):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("PRELUDE_SEED", "1")

    def offline(*args, **kwargs):
        pytest.fail("Unexpected network request in an offline test")

    monkeypatch.setattr(httpx, "request", offline)
    monkeypatch.setattr(httpx, "post", offline)


@pytest.fixture
def client():
    with TestClient(app, base_url="http://testserver/api/v1/") as c:
        yield c
