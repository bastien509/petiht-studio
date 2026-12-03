"""Telenovela Kreyòl: thin, validated wrappers over ai/telenovela/<action> (telenovela.php).

Free, quick actions are called directly from a route. Writing an episode
(``episode-write``) and describing a character photo (``character-describe``) are
AI calls that can take longer than the gateway's 30 s, so they run as jobs, and
``episode-generate`` (paid) is a job too (see jobs.py).
"""
from __future__ import annotations

import re
from typing import Any

from .petiht import PetihtClient, PetihtError

API = "ai/telenovela/"


def _id(v: Any, what: str = "id") -> int:
    try:
        i = int(v)
    except (TypeError, ValueError):
        i = 0
    if i <= 0:
        raise PetihtError("BAD_REQUEST", f"'{what}' must be a positive number")
    return i


def _text(v: Any, n: int) -> str:
    s = v if isinstance(v, str) else ""
    return re.sub(r"\s+", " ", s).strip()[:n]


def config(c: PetihtClient) -> dict[str, Any]:
    return c.get(API + "config").get("data") or {}


def series_list(c: PetihtClient) -> list[dict[str, Any]]:
    d = c.get(API + "series-list").get("data")
    return d if isinstance(d, list) else []


def series_get(c: PetihtClient, sid: Any) -> dict[str, Any]:
    return c.post(API + "series-get", {"id": _id(sid)}).get("data") or {}


def series_save(c: PetihtClient, body: dict[str, Any]) -> dict[str, Any]:
    out = {"title": _text(body.get("title"), 120), "setting": _text(body.get("setting"), 600)}
    if body.get("id"):
        out["id"] = _id(body["id"])
    if not out["title"]:
        raise PetihtError("BAD_REQUEST", "Give your series a title.")
    return c.post(API + "series-save", out).get("data") or {}


def character_save(c: PetihtClient, body: dict[str, Any]) -> dict[str, Any]:
    out = {
        "series_id": _id(body.get("seriesId"), "seriesId"),
        "name": _text(body.get("name"), 40),
        "photo_url": _text(body.get("photoUrl"), 800),
        "description": _text(body.get("description"), 600),
        "voice": _text(body.get("voice"), 160),
        "personality": _text(body.get("personality"), 300),
    }
    if body.get("id"):
        out["id"] = _id(body["id"])
    return c.post(API + "character-save", out).get("data") or {}


def episode_new(c: PetihtClient, series_id: Any) -> dict[str, Any]:
    return c.post(API + "episode-new", {"series_id": _id(series_id, "seriesId")}).get("data") or {}


def clean_lines(v: Any) -> list[dict[str, str]]:
    out = []
    for item in v if isinstance(v, list) else []:
        if isinstance(item, dict):
            out.append({"tag": _text(item.get("tag"), 30), "line": _text(item.get("line"), 300)})
    return out[:12]


def episode_save(c: PetihtClient, body: dict[str, Any]) -> dict[str, Any]:
    out: dict[str, Any] = {"id": _id(body.get("id"))}
    for k, n in (("idea", 600), ("title", 120), ("scene", 1200)):
        if k in body:
            out[k] = _text(body[k], n)
    if "lines" in body:
        out["lines"] = clean_lines(body["lines"])
    return c.post(API + "episode-save", out).get("data") or {}


def series_delete(c: PetihtClient, sid: Any) -> dict[str, Any]:
    c.post(API + "series-delete", {"id": _id(sid)})
    return {"deleted": True}


def character_delete(c: PetihtClient, cid: Any) -> dict[str, Any]:
    c.post(API + "character-delete", {"id": _id(cid)})
    return {"deleted": True}
