from datetime import date, timedelta

import pytest

from backend import ai, db

NOTES = """Training has approved the pilot.
Decision: Launch in two waves.
Preference: Send a written update.
You will send the training plan by 2030-12-30.
Who will assign a trainer?"""


def approved(notes=NOTES, **extra):
    return {"notes": notes, "facts": ai.manual(notes), **extra}


def event(offset=0, contact="mira"):
    return {
        "starts": (date.today() + timedelta(days=offset)).isoformat() + "T11:00",
        "title": "Training review",
        "contact_id": contact,
    }


def prep(c, mid="review"):
    res = c.post(f"meetings/{mid}/brief", json={"style": "Concise", "live": False})
    assert res.status_code == 200
    return res.json()


def test_public_configuration_and_bootstrap(client):
    health = client.get("health")
    assert health.json() == {"ok": True, "hindsight": False, "groq": False}
    assert health.headers["Cache-Control"] == "no-store"
    data = client.get("workspace")
    assert len(data.json()["meetings"]) == 9
    assert '"bank"' not in data.text
    assert '"bank"' not in client.get("meetings/review").text
    db.init()
    assert data.json() == client.get("workspace").json()


def test_empty_workspace_and_contact_creation(monkeypatch, client, tmp_path):
    monkeypatch.setattr(db, "DB", tmp_path / "fresh.db")
    monkeypatch.setenv("PRELUDE_SEED", "0")
    db.init()
    assert client.get("workspace").json()["contacts"] == []
    assert client.post("contacts", json={"name": " "}).status_code == 422
    cid = client.post("contacts", json={"name": "Mira Patel"}).json()["id"]
    mid = client.post("meetings", json=event(contact=cid)).json()["id"]
    assert prep(client, mid)["sources"] == []


def test_origin_and_size_limit(client):
    assert (
        client.post(
            "contacts", json={"name": "Test"}, headers={"Origin": "http://elsewhere.local"}
        ).status_code
        == 403
    )
    assert client.get("health", headers={"Origin": "null"}).status_code == 403
    assert client.get("health", headers={"Origin": "http://testserver"}).status_code == 200
    assert client.post("contacts", content=b"A" * 240001).status_code == 413


def test_edit_only_scheduled_meeting(client):
    assert client.patch("meetings/review", json=event()).status_code == 200
    row = client.get("meetings/review").json()
    assert row["title"] == "Training review" and not row["sample"]
    assert client.patch("meetings/legal", json=event()).status_code == 409
    assert client.patch("meetings/review", json=event(contact="unknown")).status_code == 404
    assert client.post("meetings", json={**event(), "minutes": 0}).status_code == 422
    assert (
        client.post("meetings", json={**event(), "starts": event()["starts"] + "Z"}).status_code
        == 422
    )


def test_analyze_is_draft_until_confirmed(client):
    data = client.post("meetings/review/analyze", json={"notes": NOTES}).json()
    assert data["provider"] == "Manual review"
    assert data["facts"] == approved()["facts"]
    assert data["facts"]["promises"][0]["due"] == "2030-12-30"
    assert not client.get("meetings/review").json()["notes"]
    assert client.post("meetings/renewal/confirm", json=approved()).status_code == 409
    assert client.post("meetings/review/confirm", json=approved()).json()["delivery"] == "local"
    assert client.post("meetings/review/confirm", json=approved()).status_code == 409
    assert client.post("meetings/review/analyze", json={"notes": NOTES}).status_code == 409
    assert client.get("meetings/review").json()["notes"] == NOTES


@pytest.mark.parametrize("bad", ["quote", "date", "duplicate", "owner", "unknown_field", "summary"])
def test_reject_invalid_confirmation(client, bad):
    body = approved()
    p = body["facts"]["promises"][0]
    if bad == "quote":
        p["quote"] = "A different conversation."
    if bad == "date":
        p["due"] = "2027-02-30"
    if bad == "duplicate":
        body["facts"]["promises"].append(p)
    if bad == "owner":
        p["owner"] = " "
    if bad == "unknown_field":
        body["bank"] = "other"
    if bad == "summary":
        body["facts"]["summary"] = " "
    assert client.post("meetings/review/confirm", json=body).status_code == 422
    assert not client.get("meetings/review").json()["notes"]


def test_bad_completion_rolls_back_notes_and_other_tasks(client):
    items = client.get("workspace").json()["tasks"]
    ids = [t["id"] for t in items]
    assert client.post("meetings/review/confirm", json=approved(completed=ids)).status_code == 409
    assert not client.get("meetings/review").json()["notes"]
    assert items == client.get("workspace").json()["tasks"]


def test_local_loop_completion_and_style_learning(client):
    b = prep(client)
    assert [s["id"] for s in b["sources"]] == ["legal", "scope", "discovery"]
    assert [s["id"] for s in b["changes"]] == ["discovery", "scope"]
    assert b["preferences"] and b["tasks"][0]["due"] < date.today().isoformat()
    completed = [t["id"] for t in b["tasks"]]
    assert (
        client.post("meetings/review/confirm", json=approved(completed=completed)).status_code
        == 200
    )
    mid = client.post("meetings", json=event(1)).json()["id"]
    b = prep(client, mid)
    assert len(b["sources"]) == 4
    assert [t["text"] for t in b["tasks"]] == ["Send the training plan"]
    for style in ["Concise"] * 5 + [
        "Detailed",
        "Detailed",
        "Action-first",
        "Action-first",
        "Concise",
    ]:
        client.post("preferences", json={"style": style})
    db.init()
    assert client.get("workspace").json()["style"] == "Action-first"
    client.delete("preferences")
    assert client.get("workspace").json()["style"] == "Concise"


def test_tracker_status_and_forgetting(client):
    key = prep(client)["tasks"][0]["id"]
    for status in ["completed", "pending", "cancelled", "pending"]:
        assert client.patch("commitments/" + key, json={"status": status}).status_code == 200
        assert (key in [t["id"] for t in prep(client)["tasks"]]) == (status == "pending")
    assert client.delete("contacts/leo/memory/legal").status_code == 404
    assert client.delete("contacts/mira/memory/legal").status_code == 200
    assert prep(client)["tasks"] == []
    assert client.get("meetings/legal").json()["notes"]
    assert key not in [t["id"] for t in client.get("workspace").json()["tasks"]]


def test_local_parser_respects_questions_and_uncertain_dates():
    result = ai.manual(
        "Maybe test this.\nWill you send a report?\nYou will follow up by 2030-13-10."
    )
    assert len(result["promises"]) == 1 and result["promises"][0]["due"] is None
    assert len(result["questions"]) == 1


def test_practice_is_grounded_in_the_retrieved_evidence(client):
    b = prep(client)
    cards = b["practice"]
    assert [c["topic"] for c in cards] == ["Decision", "Follow-up", "Preference"]
    assert [c["source"] for c in cards] == ["scope", "legal", "discovery"]
    assert cards[0]["earlier"] == "discovery" and "20-store pilot" in cards[0]["answer"]
    assert cards[1]["task"] == b["tasks"][0]["id"]
    client.patch("commitments/" + cards[1]["task"], json={"status": "completed"})
    assert prep(client)["practice"][1]["answer"] == "Share the launch checklist"
    client.delete("contacts/mira/memory/scope")
    assert "scope" not in [c["source"] for c in prep(client)["practice"]]
    off = client.post(
        "meetings/review/brief", json={"live": False, "memory": False, "style": "Concise"}
    ).json()
    assert off["practice"] == []


def test_summary_only_practice_for_a_new_contact(client):
    cid = client.post("contacts", json={"name": "June Tan"}).json()["id"]
    first = client.post("meetings", json=event(-1, cid)).json()["id"]
    new = client.post("meetings", json=event(1, cid)).json()["id"]
    assert not prep(client, new)["practice"]
    client.post("meetings/" + first + "/confirm", json=approved("Talked about onboarding."))
    card = prep(client, new)["practice"][0]
    assert card["source"] == first and card["answer"] == "Talked about onboarding."
