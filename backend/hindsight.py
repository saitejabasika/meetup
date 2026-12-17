"""Server-side Hindsight REST gateway. Never expose raw provider errors."""

import os

import httpx

from .ai import Unavailable


def enabled():
    return bool(os.getenv("HINDSIGHT_API_KEY"))


def call(bank, path, body=None, method="POST"):
    if not enabled():
        raise Unavailable("Hindsight is not configured.")
    url = os.environ.get("HINDSIGHT_URL", "https://api.hindsight.ai").rstrip("/")
    try:
        r = httpx.request(
            method,
            f"{url}/v1/default/banks/{bank}{path}",
            headers={"Authorization": "Bearer " + os.environ["HINDSIGHT_API_KEY"]},
            json=body,
            timeout=55,
        )
        if method == "DELETE" and r.status_code == 404:
            return {}
        if not r.is_success:
            raise Unavailable(f"Hindsight returned HTTP {r.status_code}. Please retry.")
        data = r.json() if r.content else {}
        if not isinstance(data, dict):
            raise Unavailable("Hindsight returned an invalid result.")
        return data
    except (httpx.HTTPError, ValueError) as exc:
        raise Unavailable("No usable response from Hindsight. Please retry.") from exc


def retain(bank, items):
    response = call(bank, "/memories", {"async": False, "items": items})
    if response.get("success") is not True:
        raise Unavailable("Hindsight did not confirm retention. Retry from History.")


def recall(bank, query):
    data = call(
        bank,
        "/memories/recall",
        {"query": query, "types": ["world", "experience"], "budget": "mid", "max_tokens": 2000},
    )
    if not isinstance(data.get("results"), list):
        raise Unavailable("Hindsight recall had no result list.")
    return data["results"]


def reflect(bank, question):
    data = call(
        bank,
        "/reflect",
        {
            "query": question,
            "fact_types": ["world", "experience"],
            "exclude_mental_models": True,
            "include": {"facts": {}},
            "budget": "low",
        },
    )
    basis = data.get("based_on") or {}
    if not isinstance(basis, dict) or basis.get("directives") or basis.get("mental_models"):
        return [], None
    sources = basis.get("memories")
    return (sources, data.get("text")) if isinstance(sources, list) else ([], None)


def remove(bank, document):
    call(bank, "/documents/" + document, method="DELETE")
