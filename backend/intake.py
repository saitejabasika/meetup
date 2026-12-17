"""The intake boundary preserves originals and only persists reviewed assertions."""

import json
from datetime import date

from fastapi import APIRouter, HTTPException

from . import ai
from .db import database, default_style, many, meeting, one, uid
from .models import Event, Notes, Person, Style, TaskChange

router = APIRouter()


@router.get("/workspace")
def workspace():
    with database() as db:
        rows = many(
            db,
            """select id,contact_id,title,starts,minutes,objective,notes,facts,delivery,sample
            from meetings order by starts,id""",
        )
        for r in rows:
            r["facts"] = json.loads(r["facts"]) if r["facts"] else None
        return {
            "contacts": many(db, "select id,name,company,role from contacts order by name"),
            "meetings": rows,
            "tasks": many(
                db,
                """select t.*, m.contact_id, m.title from tasks t join meetings m on m.id=t.meeting_id
                where m.delivery!='forgotten' order by t.due is null,t.due,t.id""",
            ),
            "style": default_style(db),
            "choices": one(db, "select count(*) n from choices")["n"],
            "today": date.today().isoformat(),
        }


@router.post("/contacts", status_code=201)
def create_contact(data: Person):
    cid = uid()
    with database() as db:
        db.execute(
            "insert into contacts values(?,?,?,?,?)",
            (cid, data.name, data.role, data.company, "prelude-" + uid()),
        )
    return {"id": cid}


def save_event(data, mid=None):
    with database() as db:
        one(db, "select id from contacts where id=?", data.contact_id)
        values = (
            data.title,
            data.contact_id,
            data.starts.isoformat(timespec="minutes"),
            data.minutes,
            data.objective,
        )
        if mid:
            if meeting(db, mid)["notes"]:
                raise HTTPException(409, "Confirmed meetings are historical records.")
            if not db.execute(
                """update meetings set title=?,contact_id=?,starts=?,minutes=?,objective=?,sample=0
              where id=? and notes is null""",
                (*values, mid),
            ).rowcount:
                raise HTTPException(409, "Meeting changed. Refresh before editing.")
        else:
            mid = uid()
            db.execute(
                """insert into meetings(title,contact_id,starts,minutes,objective,id)
              values(?,?,?,?,?,?)""",
                (*values, mid),
            )
    return {"id": mid}


@router.post("/meetings", status_code=201)
def create_meeting(data: Event):
    return save_event(data)


@router.patch("/meetings/{mid}")
def edit_meeting(mid: str, data: Event):
    return save_event(data, mid)


@router.get("/meetings/{mid}")
def get_meeting(mid: str):
    with database() as db:
        m = meeting(db, mid)
        m.pop("bank")
        m["facts"] = json.loads(m["facts"]) if m["facts"] else None
        return m


@router.post("/meetings/{mid}/analyze")
def analyze(mid: str, data: Notes):
    with database() as db:
        m = meeting(db, mid)
    if m["notes"]:
        raise HTTPException(409, "Use a new meeting for new notes.")
    warning = None
    if data.use_ai and ai.configured():
        try:
            return {"facts": ai.extract(data.notes, m), "provider": "Groq", "warning": None}
        except ai.Unavailable as exc:
            warning = str(exc)
    return {"facts": ai.manual(data.notes), "provider": "Manual review", "warning": warning}


@router.patch("/commitments/{tid}")
def change_task(tid: str, data: TaskChange):
    with database() as db:
        if not db.execute("update tasks set status=? where id=?", (data.status, tid)).rowcount:
            raise HTTPException(404, "Commitment not found.")
    return {"id": tid, "status": data.status}


@router.post("/preferences")
def choose(data: Style):
    with database() as db:
        db.execute("insert into choices(style) values(?)", (data.style,))
        return {"style": default_style(db)}


@router.delete("/preferences")
def reset():
    with database() as db:
        db.execute("delete from choices")
    return {"style": "Concise"}
