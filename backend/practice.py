"""Build a short self-check from the same approved records as the brief."""


def cards(docs, tasks, changes):
    if not docs:
        return []
    checks = []
    if changes:
        checks.append(
            {
                "topic": "Decision",
                "question": "Which decision replaced the earlier plan?",
                "answer": changes[-1]["quote"],
                "source": changes[-1]["id"],
                "earlier": changes[0]["id"],
            }
        )
    elif decision := next((d for d in docs if d["decisions"]), None):
        checks.append(
            {
                "topic": "Decision",
                "question": "What was the latest recorded decision?",
                "answer": decision["decisions"][-1]["quote"],
                "source": decision["id"],
            }
        )
    if tasks:
        first = tasks[0]
        checks.append(
            {
                "topic": "Follow-up",
                "question": "Which open promise needs attention first, and who owns it?",
                "answer": first["text"],
                "source": first["meeting_id"],
                "task": first["id"],
            }
        )
    if pref := next((d for d in docs if d["preferences"]), None):
        checks.append(
            {
                "topic": "Preference",
                "question": "How does this contact prefer to work?",
                "answer": pref["preferences"][-1]["quote"],
                "source": pref["id"],
            }
        )
    if not checks:
        checks.append(
            {
                "topic": "Context",
                "question": "Where did the latest discussion leave things?",
                "answer": docs[0]["summary"],
                "source": docs[0]["id"],
            }
        )
    return checks
