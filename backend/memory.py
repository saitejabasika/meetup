"""The workspace confirms state. Hindsight selects contextual evidence."""

import json
import threading

from fastapi import APIRouter, HTTPException
from pydantic import Field

from . import hindsight, runtime
from .ai import Unavailable
from .db import database, many, meeting, one, record
from .models import Confirmation, Model

router = APIRouter()
_delivery = threading.Lock()


def delivery_lock():
    if runtime.hosted():
        from . import postgres

        return postgres.delivery_lock()
    return _delivery


def document(row):
    facts = json.loads(row["facts"])
    lines = [row["title"], facts["summary"]]
    for key in ("decisions", "preferences", "promises"):
        for f in facts[key]:
            content = f["text"]
            if key == "promises":
                content = (
                    f["owner"] + " agreed to " + content + (" by " + f["due"] if f["due"] else "")
                )
            lines.append(key + ": " + content)
    lines += ["Open question: " + q for q in facts["questions"]]
    return {
        "document_id": row["id"],
        "timestamp": row["starts"] + ":00",
        "context": "Confirmed meeting with " + row["name"],
        "content": "\n".join(lines),
        "metadata": {"meeting_id": row["id"]},
    }


def sync(cid, mid=None):
    if not hindsight.enabled():
        raise Unavailable("No Hindsight key. Notes remain in the workspace.")
    with delivery_lock():
        with database() as db:
            bank = one(db, "select bank from contacts where id=?", cid)["bank"]
            rows = many(
                db,
                """select m.*,c.name from meetings m join contacts c on m.contact_id=c.id
                 where contact_id=? and delivery in ('local','pending') and (cast(? as text) is null or m.id=?)
                 order by starts limit 10""",
                cid,
                mid,
                mid,
            )
            if not rows:
                return 0
            # Commit the deletion obligation before any network request.
            ids = [(r["id"],) for r in rows]
            db.executemany("update meetings set delivery='pending',remote=1 where id=?", ids)
        hindsight.retain(bank, [document(r) for r in rows])
        with database() as db:
            db.executemany("update meetings set delivery='saved' where id=?", ids)
        return len(rows)


@router.post("/meetings/{mid}/confirm")
def confirm(mid: str, body: Confirmation):
    with database() as db:
        row = meeting(db, mid, lock=True)
        if row["starts"][:10] > runtime.today().isoformat():
            raise HTTPException(409, "Add notes after the meeting date arrives.")
        record(
            db, mid, body.notes, body.facts.model_dump(), "pending" if body.remember else "local"
        )
        for tid in set(body.completed):
            changed = db.execute(
                """update tasks set status='completed' where id=? and status='pending'
              and meeting_id in (select id from meetings where contact_id=? and starts<? and delivery!='forgotten')""",
                (tid, row["contact_id"], row["starts"]),
            )
            if not changed.rowcount:
                raise HTTPException(409, "This follow-up is no longer open for this contact.")
    warning = None
    if body.remember:
        try:
            sync(row["contact_id"], mid)
        except Unavailable as exc:
            warning = str(exc)
    with database() as db:
        return {"id": mid, "warning": warning, "delivery": meeting(db, mid)["delivery"]}


@router.post("/contacts/{cid}/memory/sync")
def push(cid: str):
    return {"saved": sync(cid)}


@router.get("/contacts/{cid}/memory")
def ledger(cid: str):
    with database() as db:
        one(db, "select id from contacts where id=?", cid)
        return many(
            db,
            "select id,title,starts,delivery from meetings where contact_id=? and notes is not null order by starts desc",
            cid,
        )


@router.delete("/contacts/{cid}/memory/{mid}")
def forget(cid: str, mid: str):
    with delivery_lock():
        with database() as db:
            m = meeting(db, mid)
            if m["contact_id"] != cid or not m["notes"]:
                raise HTTPException(404, "Memory not found.")
        if m["remote"]:
            hindsight.remove(m["bank"], mid)
        with database() as db:
            db.execute("update meetings set remote=0,delivery='forgotten' where id=?", (mid,))
    return {"forgotten": True}


def eligible(db, cid, before, live):
    return many(
        db,
        """select id,title,starts,facts from meetings
        where contact_id=? and starts<? and notes is not null and delivery!='forgotten'
        and (?=0 or delivery='saved') order by starts desc,id limit 100""",
        cid,
        before,
        int(live),
    )


def grounded(rows, hits):
    # Only a provider hit with an actual document in this contact's eligible ledger qualifies.
    matched = {}
    for hit in hits:
        if isinstance(hit, dict) and isinstance(hit.get("document_id"), str):
            matched.setdefault(hit["document_id"], str(hit.get("text", ""))[:420])
    return [{**r, "match": matched[r["id"]]} for r in rows if r["id"] in matched][:8]


def recall_query(m):
    return (
        f"Prepare for {m['title']} with {m['name']}. {m['objective']} "
        "What past decisions, changes, delivery promises, deadlines, open questions and communication preferences matter?"
    )


def evidence(m, live):
    if live and not hindsight.enabled():
        raise Unavailable("Hindsight is not configured. Select local rehearsal.")
    with database() as db:
        rows = eligible(db, m["contact_id"], m["starts"], live)
    if not rows or not live:
        return rows[:8], False
    hits = hindsight.recall(m["bank"], recall_query(m))
    with database() as db:
        rows = eligible(db, m["contact_id"], m["starts"], True)
    return grounded(rows, hits), True


class Search(Model):
    question: str = Field(min_length=3, max_length=500)
    reflect: bool = False


@router.post("/contacts/{cid}/memory/recall")
def inspect_memory(cid: str, body: Search):
    with database() as db:
        bank = one(db, "select bank from contacts where id=?", cid)["bank"]
    if body.reflect:
        hits, answer = hindsight.reflect(bank, body.question)
    else:
        hits, answer = hindsight.recall(bank, body.question), None
    with database() as db:
        docs = grounded(eligible(db, cid, "9999", True), hits)
    allowed = {d["id"] for d in docs}
    if not hits or not all(
        isinstance(h, dict)
        and isinstance(h.get("document_id"), str)
        and h["document_id"] in allowed
        for h in hits
    ):
        answer = None
    return {
        "answer": answer,
        "sources": [{k: r[k] for k in ("id", "title", "starts", "match")} for r in docs],
    }
