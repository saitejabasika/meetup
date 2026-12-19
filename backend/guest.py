"""One fixed, fictional Hindsight exercise. No visitor-supplied notes or prompts."""

import json
import os
import re
import sqlite3
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from datetime import date
from time import time

from fastapi import APIRouter, HTTPException

from . import ai, briefing, db, hindsight, memory, runtime, seed
from .models import Draft

router = APIRouter(prefix="/guest")
PUBLIC_ACTIONS = {"/api/v1/guest/recall", "/api/v1/guest/reflect"}
QUESTION = "Why did the Northstar pilot change from 50 stores to 20?"
TTL = {"recall": 300, "reflect": 900, "agenda": 3600}
BUSY_SECONDS = 120


def guest_key():
    return os.getenv("GUEST_HINDSIGHT_API_KEY")


def public_request(request):
    path = request.url.path
    if request.method == "POST":
        return path in PUBLIC_ACTIONS
    if request.method not in {"GET", "HEAD"}:
        return False
    return path in {"/", "/demo", "/demo/", "/mark.svg", "/plane.png"} or bool(
        re.fullmatch(r"/assets/[a-zA-Z0-9_-]+\.(?:js|css|woff2)", path)
    )


def example(day):
    # The real workspace may contain a contact with the same name or IDs.
    # Never look up guest meetings there, even after a reset or a provider outage.
    with closing(sqlite3.connect(":memory:")) as sample:
        sample.row_factory = sqlite3.Row
        sample.executescript(db.SCHEMA)
        seed.seed(sample, today=date.fromisoformat(day))
        meeting = db.meeting(sample, "review")
        rows = memory.eligible(sample, "mira", meeting["starts"], False)
        notes = {
            r["id"]: r["notes"]
            for r in db.many(
                sample,
                "SELECT id,notes FROM meetings WHERE contact_id='mira' AND notes IS NOT NULL",
            )
        }
    return meeting, rows, notes


def read(slot):
    with db.database() as conn:
        row = conn.execute(
            "SELECT payload,fetched FROM guest_cache WHERE slot=?", (slot,)
        ).fetchone()
    if not row or not row["payload"]:
        return None, 0
    return json.loads(row["payload"]), row["fetched"]


@router.post("/publish")
def publish():
    """Operator-only. Retain three fixtures once, with stable IDs across retries."""
    if not guest_key():
        raise HTTPException(503, "Configure Hindsight before publishing the guest example.")
    initial = {"bank": "prelude-guest-" + db.uid(), "day": runtime.today().isoformat()}
    with db.database() as conn:
        conn.execute(
            "INSERT INTO guest_cache(slot,payload) VALUES(?,?) ON CONFLICT DO NOTHING",
            ("fixture", json.dumps(initial)),
        )
    fixture, published = read("fixture")
    if published:
        return {"retained": 0, "published": published}
    if not claim("fixture"):
        raise HTTPException(409, "Guest setup is already in progress. Retry in two minutes.")
    meeting, rows, _ = example(fixture["day"])
    docs = [memory.document({**r, "name": meeting["name"]}) for r in reversed(rows)]
    hindsight.retain(fixture["bank"], docs, api_key=guest_key())
    now = int(time())
    with db.database() as conn:
        conn.execute("UPDATE guest_cache SET fetched=? WHERE slot='fixture'", (now,))
    return {"retained": len(docs), "published": now}


def claim(slot):
    # One atomic lease per fixed operation, shared by all serverless instances.
    # Commit before the network call. Even a timeout consumes this interval.
    now = int(time())
    with db.database() as conn:
        conn.execute("INSERT INTO guest_cache(slot) VALUES(?) ON CONFLICT DO NOTHING", (slot,))
        return bool(
            conn.execute(
                "UPDATE guest_cache SET retry_after=? WHERE slot=? AND retry_after<=?",
                (now + BUSY_SECONDS, slot, now),
            ).rowcount
        )


def cached(slot, run):
    prior, fetched = read(slot)
    if prior and fetched + TTL[slot] > time():
        return prior, "cached", fetched
    if claim(slot):
        try:
            result = run()
        except ai.Unavailable:
            pass
        else:
            now = int(time())
            with db.database() as conn:
                conn.execute(
                    "UPDATE guest_cache SET payload=?,fetched=?,retry_after=? WHERE slot=?",
                    (json.dumps(result), now, now + TTL[slot], slot),
                )
            return result, "live", now
    if prior:
        return prior, "stale", fetched
    return None, "unavailable", None


def original(row, notes):
    return {
        "id": row["id"],
        "date": row["starts"][:10],
        "title": row["title"],
        "notes": notes[row["id"]],
    }


def agendas(meeting, day, docs, tasks):
    key = os.getenv("GUEST_GROQ_API_KEY")
    if not key:
        return None
    ids = [d["id"] for d in docs]

    def draft(with_history):
        records = (
            [{**d, "tasks": [t for t in tasks if t["meeting_id"] == d["id"]]} for d in docs]
            if with_history
            else []
        )
        prompt = briefing.prompt_for(meeting, "Concise", records, tasks if with_history else [])
        prompt["today"] = day
        result = ai.generate(Draft, briefing.INSTRUCTION, prompt, api_key=key)
        if not result.points or not result.opening:
            raise ai.Unavailable("Incomplete guest agenda.")
        return result.model_dump(include={"points", "opening"})

    def generate_pair():
        with ThreadPoolExecutor(max_workers=2) as pool:
            off, on = pool.map(draft, (False, True))
        return {"off": off, "on": on, "ids": ids}

    pair, status, fetched = cached("agenda", generate_pair)
    if not pair or pair["ids"] != ids:
        return None
    return {**pair, "status": status, "retrieved": fetched}


@router.post("/recall")
def recall():
    fixture, published = read("fixture")
    day = fixture["day"] if fixture else runtime.today().isoformat()
    meeting, rows, notes = example(day)

    def retrieve():
        hits = hindsight.recall(fixture["bank"], memory.recall_query(meeting), api_key=guest_key())
        matched = memory.grounded(rows, hits)
        if not matched:
            raise ai.Unavailable("No confirmed guest records were retrieved.")
        # Only fixture IDs cross the provider boundary. Display exact source text.
        return [r["id"] for r in matched]

    ids, status, fetched = (None, "unavailable", None)
    if published and guest_key():
        ids, status, fetched = cached("recall", retrieve)
    selected = [r for r in rows if ids is None or r["id"] in ids]
    docs = [{**original(r, notes), **json.loads(r["facts"])} for r in selected]
    tasks = [
        {**promise, "id": f"{d['id']}-{index}", "meeting_id": d["id"], "status": "pending"}
        for d in docs
        for index, promise in enumerate(d["promises"])
    ]
    off = briefing.local_draft(meeting, "Concise", [], [])
    tasks.sort(key=lambda t: t["due"] or "9999")
    return {
        "status": status,
        "retrieved": fetched,
        "day": day,
        "question": QUESTION,
        "meeting": {k: meeting[k] for k in ("title", "name", "role", "company", "objective")},
        "off": off.model_dump(),
        "drafts": agendas(meeting, day, docs, tasks) if ids else None,
        "sources": docs,
        "changes": briefing.change(docs),
        "tasks": tasks,
    }


@router.post("/reflect")
def reflect():
    fixture, published = read("fixture")
    if not published or not guest_key():
        raise HTTPException(503, "Hindsight reflection is unavailable for this demo.")
    _, rows, notes = example(fixture["day"])

    def explain():
        hits, answer = hindsight.reflect(fixture["bank"], QUESTION, api_key=guest_key())
        sources = memory.grounded(rows, hits)
        allowed = {r["id"] for r in sources}
        if not (allowed and isinstance(answer, str) and answer.strip()) or not all(
            isinstance(hit, dict)
            and isinstance(hit.get("document_id"), str)
            and hit["document_id"] in allowed
            for hit in hits
        ):
            raise ai.Unavailable("No grounded reflection.")
        return {"answer": answer[:2400], "ids": list(allowed)}

    result, status, fetched = cached("reflect", explain)
    if not result:
        raise HTTPException(
            503, "No verified reflection yet. Inspect the sources or retry in two minutes."
        )
    return {
        "status": status,
        "retrieved": fetched,
        "answer": result["answer"],
        "sources": [original(r, notes) for r in rows if r["id"] in result["ids"]],
    }
