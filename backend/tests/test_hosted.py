"""Deployment checks. Only the last case uses a fresh, opt-in local Postgres database."""

import os
import secrets
import tomllib
from pathlib import Path
from urllib.parse import urlsplit

import httpx
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from backend import ai, db, memory, postgres, runtime
from backend.app import app


@pytest.fixture
def private(monkeypatch):
    monkeypatch.setenv("PRELUDE_HOSTED", "1")
    password = secrets.token_hex(24)
    monkeypatch.setenv("PRELUDE_PASSWORD", password)
    with TestClient(app, base_url="https://testserver/api/v1/") as client:
        client.auth = ("prelude", password)
        yield client


def test_vercel_manifest_matches_python_requirements():
    spec = tomllib.loads((db.ROOT / "pyproject.toml").read_text())
    assert spec["tool"]["vercel"]["entrypoint"] == "backend.app:app"
    deps = set(spec["project"]["dependencies"])
    pinned = set((db.ROOT / "backend/requirements.txt").read_text().splitlines())
    assert pinned <= deps
    assert any(dep.startswith("psycopg[binary]==") for dep in deps)


def test_production_domains_are_explicit(monkeypatch):
    for key in ("VERCEL_URL", "VERCEL_BRANCH_URL", "VERCEL_PROJECT_PRODUCTION_URL", "PRELUDE_HOST"):
        monkeypatch.delenv(key, raising=False)
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.setenv("VERCEL_URL", "my-preview.vercel.app")
    monkeypatch.setenv("VERCEL_PROJECT_PRODUCTION_URL", "prelude.vercel.app")
    monkeypatch.setenv("PRELUDE_HOST", "*.example.com")
    assert runtime.hosted()
    assert runtime.hosts() == ["my-preview.vercel.app", "prelude.vercel.app"]


def test_workspace_day_uses_configured_timezone(monkeypatch):
    from datetime import datetime
    from zoneinfo import ZoneInfo

    monkeypatch.setenv("PRELUDE_HOSTED", "1")
    assert runtime.today() == datetime.now(ZoneInfo("Asia/Kolkata")).date()
    monkeypatch.setenv("PRELUDE_TIMEZONE", "UTC")
    assert runtime.today() == datetime.now(ZoneInfo("UTC")).date()
    monkeypatch.setenv("PRELUDE_TIMEZONE", "bad/timezone")
    with pytest.raises(HTTPException) as error:
        runtime.today()
    assert error.value.status_code == 503


@pytest.mark.parametrize("password", ["", "too-short", "x" * 129])
def test_no_shared_workspace_without_configuration(private, monkeypatch, password):
    monkeypatch.setenv("PRELUDE_PASSWORD", password)
    assert private.get("workspace").status_code == 503
    assert not Path(db.DB).exists()


def test_auth_required_for_page_and_data(private):
    for url in ("https://testserver/workspace", "workspace", "health", "meetings/review"):
        res = private.get(url, auth=None)
        assert res.status_code == 401
        assert res.headers["www-authenticate"].startswith("Basic")
        assert res.headers["cache-control"] == "no-store"
    assert private.get("health", auth=("prelude", "wrong")).status_code == 401


def test_hosted_writes_require_same_site(private):
    for origin in ("", "https://other.example", "http://testserver"):
        res = private.post("contacts", headers={"Origin": origin}, json={"name": "Sam"})
        assert res.status_code == 403
    res = private.post("contacts", headers={"Origin": "https://testserver"}, json={})
    assert res.status_code == 422


def test_missing_postgres_never_uses_disposable_sqlite(private, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "invalid-connection")
    res = private.get("workspace")
    assert res.status_code == 503
    assert "invalid-connection" not in res.text
    assert not db.DB.exists()


@pytest.mark.skipif(
    not os.getenv("PRELUDE_TEST_DATABASE_URL"), reason="requires empty local Postgres"
)
def test_postgres_workflow(private, monkeypatch):
    url = os.environ["PRELUDE_TEST_DATABASE_URL"]
    assert urlsplit(url).hostname in {"localhost", "127.0.0.1", "::1"}
    monkeypatch.setenv("DATABASE_URL", url)
    with postgres.connection() as conn:
        assert conn.execute("SELECT to_regnamespace('prelude') AS ns").fetchone()["ns"] is None
    postgres.initialize.cache_clear()
    private.headers["Origin"] = "https://testserver"
    assert private.get("health").json()["hosted"]
    assert len(private.get("workspace").json()["meetings"]) == 9
    assert private.post("preferences", json={"style": "Detailed"}).json()["style"] == "Detailed"
    with postgres.delivery_lock(), pytest.raises(HTTPException) as busy, postgres.delivery_lock():
        pytest.fail("The second instance must wait for delivery.")
    assert busy.value.status_code == 409

    def provider(method, url, **kwargs):
        if url.endswith("/recall"):
            return httpx.Response(
                200,
                json={
                    "results": [
                        {"document_id": mid} for mid in ("legal", "discovery", "scope", "sketch")
                    ]
                },
            )
        return httpx.Response(200, json={"success": True})

    monkeypatch.setenv("HINDSIGHT_API_KEY", "test-only")
    monkeypatch.setattr(httpx, "request", provider)
    assert memory.sync("mira") == 3
    pair = private.post("meetings/review/compare", json={"style": "Detailed"}).json()
    assert not pair["off"]["sources"] and not pair["off"]["tasks"]
    assert len(pair["on"]["sources"]) == 3 and len(pair["on"]["tasks"]) == 2
    first, second = pair["on"]["tasks"]
    assert private.patch("commitments/" + first["id"], json={"status": "completed"}).is_success
    notes = "Decision: Launch in two waves.\nYou will send the training plan by 2030-12-30."
    body = {"notes": notes, "facts": ai.manual(notes), "completed": [first["id"]]}
    assert private.post("meetings/review/confirm", json=body).status_code == 409
    assert private.get("meetings/review").json()["notes"] is None
    body["completed"] = [second["id"]]
    assert private.post("meetings/review/confirm", json=body).is_success
    postgres.initialize.cache_clear()  # Simulate a new function instance.
    workspace = private.get("workspace").json()
    assert workspace["style"] == "Detailed" and len(workspace["meetings"]) == 9
    assert private.get("meetings/review").json()["notes"] == notes
    assert sum(t["status"] == "completed" for t in workspace["tasks"]) == 2
    assert private.delete("contacts/mira/memory/legal").is_success
    assert private.get("meetings/legal").json()["delivery"] == "forgotten"
    monkeypatch.setenv("GUEST_HINDSIGHT_API_KEY", "guest-test-only")
    assert private.post("guest/publish").json()["retained"] == 3
    sample = private.post("guest/recall", auth=None).json()
    assert sample["status"] == "live" and len(sample["tasks"]) == 2
    postgres.initialize.cache_clear()
    assert private.post("guest/recall", auth=None).json()["status"] == "cached"
    assert private.get("meetings/legal").json()["delivery"] == "forgotten"
    postgres.initialize.cache_clear()
