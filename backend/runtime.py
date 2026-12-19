"""The desktop launcher stays local. Hosted requests share one private workspace."""

import base64
import os
import re
from datetime import date, datetime
from secrets import compare_digest
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import HTTPException


def hosted():
    return os.getenv("VERCEL") == "1" or os.getenv("PRELUDE_HOSTED") == "1"


def today():
    if not hosted():
        return date.today()
    try:
        return datetime.now(ZoneInfo(os.getenv("PRELUDE_TIMEZONE", "Asia/Kolkata"))).date()
    except (ValueError, ZoneInfoNotFoundError):
        raise HTTPException(503, "Check PRELUDE_TIMEZONE in the project settings.") from None


def hosts():
    if not hosted():
        return ["localhost", "127.0.0.1", "testserver"]
    names = ("VERCEL_URL", "VERCEL_BRANCH_URL", "VERCEL_PROJECT_PRODUCTION_URL", "PRELUDE_HOST")
    values = [os.environ.get(name, "").strip().lower() for name in names]
    return [h for h in values if re.fullmatch(r"[a-z0-9][a-z0-9.-]*", h)] or [
        "unconfigured.invalid"
    ]


def password_ready():
    password = os.getenv("PRELUDE_PASSWORD", "")
    return 24 <= len(password) <= 128 and password.isascii() and password.isprintable()


def authenticated(request):
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    expected = base64.b64encode(("prelude:" + os.environ["PRELUDE_PASSWORD"]).encode())
    return scheme.lower() == "basic" and compare_digest(token.encode(), expected)
