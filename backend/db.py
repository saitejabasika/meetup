"""Confirmed records live in SQLite on desktop or in Postgres when hosted."""

import json
import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from uuid import uuid4

from dotenv import load_dotenv
from fastapi import HTTPException

from . import runtime

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / ".env")
DB = Path(os.getenv("PRELUDE_DB", str(ROOT / "data" / "prelude.sqlite")))
SCHEMA = """
CREATE TABLE IF NOT EXISTS contacts (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL, company TEXT NOT NULL,
 bank TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS meetings (
 id TEXT PRIMARY KEY, contact_id TEXT REFERENCES contacts(id) NOT NULL, title TEXT NOT NULL,
 starts TEXT NOT NULL, minutes INTEGER NOT NULL, objective TEXT NOT NULL, notes TEXT,
 facts TEXT, delivery TEXT NOT NULL DEFAULT 'none', remote INTEGER NOT NULL DEFAULT 0,
 sample INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS timeline ON meetings(contact_id,starts);
CREATE TABLE IF NOT EXISTS tasks (
 id TEXT PRIMARY KEY, meeting_id TEXT NOT NULL REFERENCES meetings(id),
 text TEXT NOT NULL, owner TEXT NOT NULL, due TEXT, quote TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending'
);
CREATE TABLE IF NOT EXISTS choices (
 id INTEGER PRIMARY KEY, style TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS runs (
 id INTEGER PRIMARY KEY, meeting_id TEXT NOT NULL REFERENCES meetings(id),
 created TEXT DEFAULT CURRENT_TIMESTAMP, mode TEXT, provider TEXT, elapsed_ms INTEGER, source_count INTEGER
);
CREATE TABLE IF NOT EXISTS guest_cache (
 slot TEXT PRIMARY KEY, payload TEXT, fetched INTEGER NOT NULL DEFAULT 0,
 retry_after INTEGER NOT NULL DEFAULT 0
);
"""


def uid():
    return uuid4().hex


@contextmanager
def database():
    if runtime.hosted():
        from . import postgres

        with postgres.database() as db:
            yield db
        return
    db = sqlite3.connect(DB, timeout=5)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    try:
        with db:
            yield db
    finally:
        db.close()


def init():
    if runtime.hosted():
        # The first authenticated workspace operation initializes Postgres.
        return
    DB.parent.mkdir(exist_ok=True, parents=True)
    with database() as db:
        db.executescript(SCHEMA)
        if (
            not db.execute("select 1 from contacts").fetchone()
            and os.getenv("PRELUDE_SEED", "1") == "1"
        ):
            from .seed import seed

            seed(db)


def one(db, query, *args):
    row = db.execute(query, args).fetchone()
    if not row:
        raise HTTPException(404, "Record not found.")
    return dict(row)


def many(db, query, *args):
    return [dict(r) for r in db.execute(query, args)]


def meeting(db, mid, *, lock=False):
    if lock and not runtime.hosted():
        db.execute("begin immediate")
    return one(
        db,
        """select m.*, c.name,c.company,c.role,c.bank from meetings m
    join contacts c on c.id=m.contact_id where m.id=?"""
        + (" FOR UPDATE OF m" if lock and runtime.hosted() else ""),
        mid,
    )


def record(db, mid, notes, facts, delivery="local"):
    saved = db.execute(
        """update meetings set notes=?,facts=?,delivery=?
    where id=? and notes is null""",
        (notes, json.dumps(facts), delivery, mid),
    )
    if not saved.rowcount:
        raise HTTPException(409, "This meeting already has confirmed notes. Refresh to see them.")
    for p in facts["promises"]:
        db.execute(
            """insert into tasks(id,meeting_id,text,owner,due,quote)
          values(?,?,?,?,?,?)""",
            (uid(), mid, p["text"], p["owner"], p["due"], p["quote"]),
        )


def default_style(db):
    # Most frequent style in the five most recent choices wins. Use recency for ties.
    row = db.execute("""select style from (select id,style from choices order by id desc limit 5) as recent
        group by style order by count(*) desc,max(id) desc limit 1""").fetchone()
    return row["style"] if row else "Concise"
