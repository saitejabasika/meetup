"""Synthetic examples, dated relative to the first launch. No network activity."""

from datetime import timedelta

from . import runtime
from .db import record, uid


def seed(db, *, today=None):
    today = today or runtime.today()

    def day(delta):
        return (today + timedelta(days=delta)).isoformat()

    people = [
        ("mira", "Mira Patel", "VP of Product", "Northstar"),
        ("leo", "Leo Park", "Design Lead", "Studio Current"),
        ("nia", "Nia Brooks", "Operations Director", "Birch Labs"),
    ]
    for key, name, role, company in people:
        db.execute(
            "insert into contacts values(?,?,?,?,?)", (key, name, role, company, "prelude-" + uid())
        )

    def add(mid, cid, title, delta, time, objective):
        db.execute(
            """insert into meetings(id,contact_id,title,starts,minutes,objective,sample)
          values(?,?,?,?,30,?,1)""",
            (mid, cid, title, day(delta) + "T" + time, objective),
        )

    def past(mid, cid, title, delta, summary, decision, preference="", tasks=(), questions=()):
        add(mid, cid, title, delta, "09:00", title)
        notes = summary + "\nDecision: " + decision
        if preference:
            notes += "\nPreference: " + preference
        promises = []
        for owner, action, due in tasks:
            line = f"{owner} will {action[0].lower() + action[1:]} by {day(due)}."
            notes += "\n" + line
            promises.append({"text": action, "owner": owner, "due": day(due), "quote": line})
        if questions:
            notes += "\n" + "\n".join(questions)
        record(
            db,
            mid,
            notes,
            {
                "summary": summary,
                "decisions": [{"text": decision, "quote": decision}],
                "preferences": [{"text": preference, "quote": preference}] if preference else [],
                "promises": promises,
                "questions": list(questions),
            },
        )

    past(
        "discovery",
        "mira",
        "Rollout planning",
        -28,
        "Mira proposed a 50-store launch. Training capacity was still an open question.",
        "Plan for 50 stores, subject to a staffing review.",
        "Mira prefers decisions first and a short written recap.",
    )
    past(
        "scope",
        "mira",
        "Pilot scope review",
        -14,
        "The training team can support only 20 stores in the first wave.",
        "Replace the 50-store proposal with a 20-store pilot.",
    )
    past(
        "legal",
        "mira",
        "Legal and launch readiness",
        -5,
        "Mira approved a pilot for 20 stores. The team is ready to start once legal signs off on the data terms. She wants the launch date locked this week.",
        "Wait for legal approval before launch.",
        tasks=[("You", "Send revised data terms", -2), ("Mira", "Share the launch checklist", 0)],
        questions=["When can legal confirm the data terms?", "Which date works for the pilot?"],
    )
    past(
        "sketch",
        "leo",
        "Design direction",
        -12,
        "Leo chose a high-contrast checkout flow for testing.",
        "Use the high-contrast design in the next prototype.",
        "Leo prefers a visual example before discussing details.",
    )
    past(
        "test",
        "leo",
        "Prototype feedback",
        -3,
        "Leo wants a keyboard navigation test before the usability study.",
        "Run accessibility checks before testing.",
        tasks=[("You", "Send the accessibility report", 1)],
    )
    past(
        "budget",
        "nia",
        "Renewal options",
        -4,
        "Nia asked for an annual quote with quarterly billing.",
        "Hold the renewal until finance approves quarterly billing.",
        "Nia prefers cost comparisons in writing.",
        questions=["Has finance approved the billing schedule?"],
    )
    add(
        "review",
        "mira",
        "Northstar rollout review",
        0,
        "10:30",
        "Confirm the rollout plan, owners and launch date.",
    )
    add("design", "leo", "Design sync", 0, "14:00", "Select the next usability test.")
    add("renewal", "nia", "Renewal check-in", 1, "11:00", "Agree on the renewal terms.")
