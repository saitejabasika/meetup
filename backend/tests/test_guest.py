"""Guest functionality and separation from the operator's workspace."""

import json
from concurrent.futures import ThreadPoolExecutor

import httpx
import pytest

from backend import db, guest


@pytest.fixture
def calls(monkeypatch):
    monkeypatch.setenv("GUEST_HINDSIGHT_API_KEY", "offline-test-key")
    calls = []

    def request(method, url, json, **options):
        calls.append((url, json))
        if url.endswith("/recall"):
            return httpx.Response(
                200,
                json={
                    "results": [
                        {"document_id": k, "text": "internal provider field"}
                        for k in ("legal", "discovery", "scope", "scope", "unrelated")
                    ]
                },
            )
        if url.endswith("/reflect"):
            return httpx.Response(
                200,
                json={
                    "text": "Training capacity limited the pilot.",
                    "based_on": {
                        "memories": [{"document_id": "scope"}, {"document_id": "discovery"}]
                    },
                },
            )
        return httpx.Response(200, json={"success": True})

    monkeypatch.setattr(httpx, "request", request)
    return calls


def test_public_urls_and_owner_boundary(client, monkeypatch):
    monkeypatch.setenv("PRELUDE_HOSTED", "1")
    monkeypatch.setenv("PRELUDE_PASSWORD", "x" * 36)
    res = client.get("http://testserver/?meeting=review", follow_redirects=False)
    assert res.status_code == 307 and res.headers["location"] == "/demo"
    assert client.get("http://testserver/demo").status_code != 401
    for path in (
        "http://testserver/workspace",
        "workspace",
        "health",
        "meetings/legal",
        "contacts/mira/memory",
        "http://testserver/openapi.json",
    ):
        assert client.get(path).status_code == 401
    for path in (
        "guest/publish",
        "contacts",
        "meetings/review/brief",
        "contacts/mira/memory/recall",
        "contacts/mira/memory/sync",
    ):
        assert client.post(path, headers={"Origin": "https://testserver"}).status_code == 401
    assert client.delete("contacts/mira/memory/legal").status_code == 401
    assert client.patch("commitments/guest").status_code == 401
    assert client.post("guest/recall").status_code == 403
    assert (
        client.post("guest/reflect", headers={"Origin": "https://elsewhere.example"}).status_code
        == 403
    )


def test_guest_does_not_take_questions_or_records(client, calls):
    for action in ("guest/recall", "guest/reflect"):
        assert client.post(action, json={"question": "something else"}).status_code == 400
        assert client.post(action + "?bank=another").status_code == 400
    assert not calls


def test_publish_once_and_only_fixture_sources(client, calls):
    with db.database() as conn:
        conn.execute("UPDATE meetings SET notes='private transcript', facts='{}' WHERE id='legal'")
        private = db.meeting(conn, "review")["bank"]
    before = client.get("workspace").json()
    assert client.post("guest/publish").json()["retained"] == 3
    assert client.post("guest/publish").json()["retained"] == 0
    assert len(calls) == 1
    assert "/banks/prelude-guest-" in calls[0][0] and private not in calls[0][0]
    assert [x["document_id"] for x in calls[0][1]["items"]] == ["discovery", "scope", "legal"]
    assert "private transcript" not in str(calls)
    for action in ("guest/recall", "guest/reflect"):
        result = client.post(action)
        assert result.status_code == 200
        assert result.headers["cache-control"] == "no-store"
        data = result.json()
        assert data["status"] == "live" and data["retrieved"]
        for term in (
            "internal provider field",
            "private transcript",
            "prelude-guest-",
            "offline-test-key",
            "unrelated",
            private,
        ):
            assert term not in result.text
        if action.endswith("/recall"):
            assert [s["id"] for s in data["sources"]] == ["legal", "scope", "discovery"]
            assert len(data["tasks"]) == 2 and len(data["changes"]) == 2
            assert "20 stores" not in str(data["off"])
        else:
            assert len(data["sources"]) == 2 and "Training" in data["answer"]
        assert client.post(action).json()["status"] == "cached"
    assert len(calls) == 3
    assert client.get("workspace").json() == before


def test_unpublished_and_unavailable_are_labeled(client, calls, monkeypatch):
    assert client.post("guest/recall").json()["status"] == "unavailable"
    assert client.post("guest/reflect").status_code == 503
    assert not calls
    client.post("guest/publish")

    def outage(*args, **kwargs):
        calls.append("offline")
        return httpx.Response(503, text="internal response")

    monkeypatch.setattr(httpx, "request", outage)
    for _ in range(2):
        result = client.post("guest/recall")
        assert result.json()["status"] == "unavailable"
        assert "internal response" not in result.text
    assert calls.count("offline") == 1


def test_cache_refresh_failure_returns_honest_stale_result(client, calls, monkeypatch):
    client.post("guest/publish")
    live = client.post("guest/recall").json()
    monkeypatch.setattr(guest, "time", lambda: live["retrieved"] + 301)
    monkeypatch.setattr(httpx, "request", lambda *args, **kwargs: httpx.Response(429))
    stale = client.post("guest/recall").json()
    assert stale["status"] == "stale" and stale["retrieved"] == live["retrieved"]
    assert stale["sources"] == live["sources"]


def test_no_unverified_reflection(client, calls, monkeypatch):
    client.post("guest/publish")
    result = {
        "text": "unsupported claim",
        "based_on": {"memories": [{"document_id": "legal"}, {"document_id": "other"}]},
    }
    monkeypatch.setattr(httpx, "request", lambda *a, **k: httpx.Response(200, json=result))
    res = client.post("guest/reflect")
    assert res.status_code == 503 and "unsupported claim" not in res.text


def test_only_one_refresh_for_simultaneous_guests(client, calls):
    client.post("guest/publish")
    with ThreadPoolExecutor(max_workers=6) as pool:
        runs = list(pool.map(lambda _: guest.recall(), range(6)))
    assert sum(r["status"] == "live" for r in runs) == 1
    assert len(calls) == 2
    assert all("prelude-guest-" not in json.dumps(r) for r in runs)


def test_guest_records_work_without_private_seed(client, monkeypatch, calls, tmp_path):
    monkeypatch.setattr(db, "DB", tmp_path / "empty.sqlite")
    monkeypatch.setenv("PRELUDE_SEED", "0")
    db.init()
    assert client.post("guest/publish").json()["retained"] == 3
    result = client.post("guest/recall").json()
    assert len(result["sources"]) == 3
    assert not client.get("workspace").json()["meetings"]


def test_dedicated_guest_keys_and_separate_contexts(client, calls, monkeypatch):
    monkeypatch.setenv("HINDSIGHT_API_KEY", "private-memory-test")
    monkeypatch.delenv("GUEST_HINDSIGHT_API_KEY")
    assert client.post("guest/publish").status_code == 503
    assert not calls
    request = httpx.request
    monkeypatch.setenv("HINDSIGHT_URL", "https://private.example")
    monkeypatch.setenv("GUEST_HINDSIGHT_API_KEY", "guest-memory-test")
    monkeypatch.setenv("GUEST_GROQ_API_KEY", "guest-writer-test")
    monkeypatch.setenv("GROQ_API_KEY", "private-writer-test")
    prompts = []

    def memory_request(method, url, **options):
        assert url.startswith("https://api.hindsight.ai/")
        assert options["headers"]["Authorization"] == "Bearer guest-memory-test"
        return request(method, url, **options)

    def writer(url, **options):
        assert options["headers"]["Authorization"] == "Bearer guest-writer-test"
        prompt = json.loads(options["json"]["messages"][1]["content"])
        prompts.append(prompt)
        draft = {"opening": "Hello Mira", "points": ["Review the pilot."], "questions": []}
        return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps(draft)}}]})

    monkeypatch.setattr(httpx, "request", memory_request)
    monkeypatch.setattr(httpx, "post", writer)
    assert client.post("guest/recall").json()["status"] == "unavailable"
    assert client.post("guest/publish").json()["retained"] == 3
    first = client.post("guest/recall")
    assert "guest-memory-test" not in first.text and "guest-writer-test" not in first.text
    assert first.json()["drafts"]["status"] == "live"
    assert client.post("guest/recall").json()["drafts"]["status"] == "cached"
    assert client.post("guest/reflect").json()["status"] == "live"
    off, on = sorted(prompts, key=lambda p: len(p["history_newest_first"]))
    assert off["meeting"] == on["meeting"] and off["today"] == first.json()["day"]
    assert not off["history_newest_first"] and not off["open_actions"]
    assert len(on["history_newest_first"]) == 3 and len(on["open_actions"]) == 2
    assert "internal provider field" not in str(prompts)


def test_writer_failure_keeps_recalled_evidence_and_cools_down(client, calls, monkeypatch):
    monkeypatch.setenv("GUEST_GROQ_API_KEY", "test")
    attempts = []

    def limited(*args, **kwargs):
        attempts.append(1)
        return httpx.Response(429)

    monkeypatch.setattr(httpx, "post", limited)
    client.post("guest/publish")
    first = client.post("guest/recall").json()
    assert first["status"] == "live" and first["drafts"] is None and len(first["tasks"]) == 2
    count = len(attempts)
    assert client.post("guest/recall").json()["drafts"] is None
    assert 1 <= count <= 2 and len(attempts) == count
