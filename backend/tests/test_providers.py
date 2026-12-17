"""Exercise the real HTTP adapters with deterministic, in-memory responses."""

import httpx
import pytest

from backend import ai, db, hindsight, memory


@pytest.fixture
def cloud(monkeypatch):
    monkeypatch.setenv("HINDSIGHT_API_KEY", "offline-fixture")
    calls = []

    def request(method, url, json, **kwargs):
        calls.append((method, url, json))
        if url.endswith("/memories/recall"):
            return httpx.Response(
                200,
                json={
                    "results": [
                        {"document_id": i, "text": "match"}
                        for i in ("legal", "scope", "discovery", "test", "unknown", "scope")
                    ]
                },
            )
        if method == "DELETE":
            return httpx.Response(404)
        return httpx.Response(200, json={"success": True})

    monkeypatch.setattr(httpx, "request", request)
    return calls


def test_retain_payload_is_reviewed_and_idempotent(client, cloud):
    assert memory.sync("mira") == 3
    assert memory.sync("mira") == 0
    assert len(cloud) == 1
    method, url, payload = cloud[0]
    assert method == "POST" and "/banks/prelude-" in url
    assert payload["async"] is False
    assert [d["document_id"] for d in payload["items"]] == ["discovery", "scope", "legal"]
    assert "Send revised data terms" in payload["items"][-1]["content"]
    assert client.get("meetings/legal").json()["notes"] not in payload["items"][-1]["content"]
    assert memory.sync("leo") == 2
    assert cloud[1][1] != url
    assert client.delete("contacts/mira/memory/legal").status_code == 200
    assert cloud[-1][0] == "DELETE" and cloud[-1][1].endswith("/documents/legal")
    assert memory.sync("mira") == 0


def test_no_cloud_read_or_write_in_off_or_rehearsal(client, cloud):
    memory.sync("mira")
    cloud.clear()
    path = "meetings/review/brief"
    off = client.post(path, json={"memory": False, "style": "Concise"}).json()
    assert off["provider"] == "Off" and not off["recalled"]
    assert not any(off[k] for k in ["tasks", "changes", "preferences", "sources"])
    assert "20 stores" not in str(off)
    assert client.post(path, json={"live": False, "style": "Concise"}).json()["provider"] == "Local"
    assert (
        client.post(
            "meetings/review/compare", json={"memory": False, "style": "Concise"}
        ).status_code
        == 409
    )
    assert not cloud


def test_compare_one_variable_and_filter_provider_results(monkeypatch, client, cloud):
    memory.sync("mira")
    memory.sync("leo")
    prompts = []
    monkeypatch.setenv("GROQ_API_KEY", "offline-fixture")

    def fake(schema, instruction, data):
        prompts.append(data)
        return schema(opening="Ready?", points=["Discuss"], questions=["When?"])

    monkeypatch.setattr(ai, "generate", fake)
    pair = client.post("meetings/review/compare", json={"style": "Detailed"}).json()
    assert pair["on"]["writer"] == pair["off"]["writer"] == "Groq"
    assert pair["off"]["sources"] == []
    assert [s["id"] for s in pair["on"]["sources"]] == ["legal", "scope", "discovery"]
    assert len(pair["on"]["tasks"]) == 2
    off, on = sorted(prompts, key=lambda p: len(p["open_actions"]))
    assert off["meeting"] == on["meeting"] and off["style"] == on["style"]
    assert not off["history_newest_first"] and not off["closed_actions"]
    assert all("Leo" not in str(p) and "bank" not in str(p) for p in prompts)
    assert len([c for c in cloud if c[1].endswith("/recall")]) == 1


def test_memory_does_not_leak_future_or_departed_records(client, cloud):
    memory.sync("mira")
    with db.database() as conn:
        conn.execute(
            "update meetings set starts=(select starts from meetings where id='scope') where id='review'"
        )
    brief = client.post("meetings/review/brief", json={"style": "Concise"}).json()
    assert [s["id"] for s in brief["sources"]] == ["discovery"]
    assert not brief["tasks"]


def test_empty_recall_never_substitutes_local_rows(monkeypatch, client, cloud):
    memory.sync("mira")
    monkeypatch.setattr(hindsight, "recall", lambda *args: [])
    b = client.post("meetings/review/brief", json={"style": "Concise"}).json()
    assert b["recalled"] and not b["sources"] and not b["tasks"] and not b["practice"]


def test_timeout_stays_retryable_and_cannot_claim_deletion(monkeypatch, client, cloud):
    notes = "Training was confirmed."
    with monkeypatch.context() as patch:

        def down(*args, **kwargs):
            raise httpx.ReadTimeout("private-provider-detail")

        patch.setattr(httpx, "request", down)
        res = client.post(
            "meetings/review/confirm",
            json={"notes": notes, "facts": ai.manual(notes), "remember": True},
        )
        assert res.json()["delivery"] == "pending" and res.json()["warning"]
        assert "private-provider-detail" not in res.text
        assert client.delete("contacts/mira/memory/review").status_code == 502
        assert client.get("meetings/review").json()["delivery"] == "pending"
    assert client.post("contacts/mira/memory/sync").json()["saved"] == 4
    assert client.get("meetings/review").json()["delivery"] == "saved"
    assert not client.post("contacts/mira/memory/sync").json()["saved"]


def test_no_false_success_on_empty_provider_reply(monkeypatch, client, cloud):
    monkeypatch.setattr(httpx, "request", lambda *a, **kw: httpx.Response(200, json={}))
    assert client.post("contacts/mira/memory/sync").status_code == 502
    assert {r["delivery"] for r in client.get("contacts/mira/memory").json()} == {"pending"}
    assert client.post("contacts/mira/memory/recall", json={"question": "Why?"}).status_code == 502


@pytest.mark.parametrize(
    "basis,visible",
    [
        ({"memories": [{"document_id": "scope", "text": "20 stores"}]}, True),
        ({"memories": [{"document_id": "legal"}, {"document_id": "test"}]}, False),
        ({"memories": [{"document_id": "scope"}], "directives": ["other"]}, False),
        ({"memories": []}, False),
    ],
)
def test_reflection_requires_eligible_documents(monkeypatch, client, cloud, basis, visible):
    memory.sync("mira")
    monkeypatch.setattr(
        httpx,
        "request",
        lambda *a, **kw: httpx.Response(200, json={"text": "Reason", "based_on": basis}),
    )
    result = client.post(
        "contacts/mira/memory/recall", json={"question": "Why change?", "reflect": True}
    ).json()
    assert result["answer"] == ("Reason" if visible else None)
    assert all(s["id"] != "test" for s in result["sources"])


@pytest.mark.parametrize("code", [429, 500, 200])
def test_ai_error_shows_manual_recovery(monkeypatch, client, code):
    monkeypatch.setenv("GROQ_API_KEY", "offline-fixture")
    monkeypatch.setattr(
        httpx, "post", lambda *a, **kw: httpx.Response(code, text="internal-response")
    )
    result = client.post("meetings/review/analyze", json={"notes": "You will send the plan."})
    assert result.json()["provider"] == "Manual review" and result.json()["warning"]
    assert "internal-response" not in result.text
    assert result.json()["facts"]["promises"][0]["text"] == "Send the plan"


def test_malformed_ai_quote_requires_review(monkeypatch, client):
    monkeypatch.setenv("GROQ_API_KEY", "offline-fixture")
    monkeypatch.setattr(
        ai, "generate", lambda schema, *args: schema(**ai.manual("You will buy a helicopter."))
    )
    result = client.post(
        "meetings/review/analyze", json={"notes": "Mira reviewed the draft."}
    ).json()
    assert result["provider"] == "Manual review" and result["warning"]
    assert not result["facts"]["promises"]


def test_mixed_writer_comparison_fails_explicitly(monkeypatch, client, cloud):
    memory.sync("mira")
    monkeypatch.setenv("GROQ_API_KEY", "offline-fixture")

    def fake(schema, instruction, data):
        if data["open_actions"]:
            raise ai.Unavailable("rate limited")
        return schema(opening="Ready?", points=["Discuss"], questions=[])

    monkeypatch.setattr(ai, "generate", fake)
    result = client.post("meetings/review/compare", json={"style": "Concise"})
    assert result.status_code == 502 and "fair comparison" in result.text
