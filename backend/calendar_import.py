"""Preview a bounded calendar file without storing it, inviting people or expanding recurrences."""

from datetime import datetime, timedelta

from fastapi import APIRouter, HTTPException
from icalendar import Calendar
from pydantic import Field

from .models import Model

router = APIRouter()


class CalendarText(Model):
    content: str = Field(min_length=15, max_length=120000)


def instant(event, field):
    value = event[field]
    stamp = value.dt
    if not isinstance(stamp, datetime) or (value.params.get("TZID") and stamp.tzinfo is None):
        raise ValueError("Unsupported date or time zone")
    return stamp


def preview(event):
    if (
        event.errors
        or str(event.get("STATUS", "")).upper() == "CANCELLED"
        or any(key in event for key in ("RRULE", "RDATE", "RECURRENCE-ID"))
    ):
        return None
    start = instant(event, "DTSTART")
    if "DTEND" in event:
        end = instant(event, "DTEND")
        if bool(start.tzinfo) != bool(end.tzinfo):
            return None
        duration = end.timestamp() - start.timestamp()
    else:
        duration = event.decoded("DURATION", timedelta(minutes=30)).total_seconds()
    if not 300 <= duration <= 28800 or duration % 60:
        return None
    title = " ".join(str(event.get("SUMMARY", "")).split())[:160] or "Untitled meeting"
    people = event.get("ATTENDEE", [])
    names = [
        str(p.params["CN"]).strip()[:80]
        for p in (people if isinstance(people, list) else [people])
        if p.params.get("CN")
    ]
    return {
        "title": title,
        "minutes": int(duration // 60),
        "starts": start.astimezone().replace(tzinfo=None).isoformat(timespec="minutes"),
        "attendees": list(dict.fromkeys(names))[:4],
    }


@router.post("/calendar/preview")
def parse_invite(data: CalendarText):
    try:
        calendar = Calendar.from_ical(data.content)
        if calendar.name != "VCALENDAR" or str(calendar.get("METHOD", "")).upper() == "CANCEL":
            raise ValueError()
        events = calendar.walk("VEVENT")
    except (
        ValueError,
        TypeError,
        KeyError,
        AttributeError,
        IndexError,
        OverflowError,
        RecursionError,
    ) as exc:
        raise HTTPException(422, "Choose a valid .ics calendar invitation.") from exc
    if len(events) > 50:
        raise HTTPException(422, "Choose a smaller file with up to 50 events.")
    rows = []
    for event in events:
        try:
            row = preview(event)
        except (ValueError, KeyError, TypeError, OSError, AttributeError, OverflowError):
            continue
        if row and row not in rows:
            rows.append(row)
    if not rows:
        raise HTTPException(
            422, "Choose a timed, non-recurring meeting between 5 minutes and 8 hours."
        )
    return {"events": sorted(rows, key=lambda x: x["starts"]), "skipped": len(events) - len(rows)}
