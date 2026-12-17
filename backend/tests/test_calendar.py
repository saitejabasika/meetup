from datetime import datetime

import pytest


def invitation(*bodies):
    entries = "".join(f"BEGIN:VEVENT\n{b}\nEND:VEVENT\n" for b in bodies)
    return "BEGIN:VCALENDAR\nVERSION:2.0\n" + entries + "END:VCALENDAR"


def post(client, *bodies):
    return client.post("calendar/preview", json={"content": invitation(*bodies)})


def test_preview_converts_utc_and_does_not_save_private_fields(client):
    before = client.get("workspace").json()
    r = post(
        client,
        "DTSTART:20261221T043000Z\nDTEND:20261221T050000Z\nSUMMARY:Northstar\\, launch\n review\nATTENDEE;CN=Mira Patel:mailto:private@example.org\nDESCRIPTION:Sensitive note\nURL:https://example.org",
    )
    assert r.status_code == 200
    event = r.json()["events"][0]
    assert event["title"] == "Northstar, launchreview"
    assert event["starts"] == datetime.fromisoformat(
        "2026-12-21T04:30:00+00:00"
    ).astimezone().strftime("%Y-%m-%dT%H:%M")
    assert event["attendees"] == ["Mira Patel"] and event["minutes"] == 30
    assert "example.org" not in r.text and "Sensitive" not in r.text
    assert before == client.get("workspace").json()


def test_duration_default_and_timed_selection(client):
    later = "DTSTART:20300502T103000\nDURATION:PT45M"
    early = "DTSTART:20300501T110000"
    res = post(client, later, early, later, "DTSTART;VALUE=DATE:20300505")
    assert res.status_code == 200
    assert [d["minutes"] for d in res.json()["events"]] == [30, 45]
    assert res.json()["skipped"] == 2


def test_named_timezone(client):
    result = post(
        client, "DTSTART;TZID=Asia/Kolkata:20261221T100000\nDTEND;TZID=Asia/Kolkata:20261221T103000"
    )
    assert result.json()["events"][0]["starts"] == datetime.fromisoformat(
        "2026-12-21T10:00:00+05:30"
    ).astimezone().strftime("%Y-%m-%dT%H:%M")


@pytest.mark.parametrize(
    "entry",
    [
        "DTSTART;VALUE=DATE:20261224",
        "DTSTART:20261221T023000Z\nRRULE:FREQ=WEEKLY",
        "DTSTART:20261221T023000Z\nSTATUS:CANCELLED",
        "DTSTART:20261221T043000Z\nDTEND:20261221T040000Z",
        "DTSTART;TZID=Unknown/Place:20261221T043000",
        "DTSTART:20261221T043000\nDURATION:PT10H",
        "SUMMARY:No date",
    ],
)
def test_unsupported_events(client, entry):
    assert post(client, entry).status_code == 422


def test_reject_invalid_and_unbounded_inputs(client):
    assert (
        client.post("calendar/preview", json={"content": "This is plain text."}).status_code == 422
    )
    assert post(client, *(["DTSTART:20300502T103000"] * 51)).status_code == 422
