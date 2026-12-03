"""Prices come from Petiht, never from this app (R6, hard rule 5).

Sources (all read in the Petiht source for this build):
- Restore:    GET ai/quick-post/config  -> data.cost (USD), data.cost_agc (credits)
- Video:      GET ai/telenovela/config  -> data.costs_by_duration["<d>"]["<res>"] (credits).
              Petiht has no ai/petiht-pro/config; this table is built on the server by
              video_credits_omni_flash_i2v_cost_vc(), the same function petiht-pro/generate
              charges with.
- Telenovela: the same table (episode-generate goes through petiht-pro/generate).
- Skills:     GET ai/skills/catalog     -> skills[].cost_credits (credits).

The confirmed price is one number in credits. ``confirm`` re-reads Petiht's price and
refuses when there is no confirmation or when the price is not the one confirmed.
"""
from __future__ import annotations

from typing import Any

from .petiht import PetihtClient, PetihtError

DURATIONS = (5, 8, 10, 15)
RESOLUTIONS = ("360p", "720p", "1080p")
ASPECTS_VIDEO = ("9:16", "16:9", "1:1")
IMAGE_TIERS = ("standard", "quality")
# ai/goat/generate-image accepts more; these are the ones its config lists (goat_studio.php).
ASPECTS_IMAGE = ("1:1", "16:9", "9:16", "4:3", "3:4")
TOLERANCE = 0.005


def _num(v: Any) -> float | None:
    try:
        if isinstance(v, bool):
            return None
        return float(v)
    except (TypeError, ValueError):
        return None


def video_options(options: dict[str, Any]) -> tuple[int, str]:
    try:
        d = int(options.get("duration", 10))
    except (TypeError, ValueError):
        d = 0
    r = options.get("resolution", "360p")
    if d not in DURATIONS:
        raise PetihtError("BAD_REQUEST", "Choose 5, 8, 10 or 15 seconds.")
    if r not in RESOLUTIONS:
        raise PetihtError("BAD_REQUEST", "Choose 360p, 720p or 1080p.")
    return d, r


def quote(client: PetihtClient, tool: str, options: dict[str, Any] | None = None) -> dict[str, Any]:
    """Petiht's price for one generation: {tool, credits, usd?, source, options}."""
    options = options or {}
    if tool == "restore":
        d = client.get("ai/quick-post/config").get("data") or {}
        if d.get("enabled") is False:
            raise PetihtError("PETIHT_ERROR", "Petiht has turned photo restoration off for now.")
        usd, credits = _num(d.get("cost")), _num(d.get("cost_agc"))
        if credits is None or usd is None:
            raise PetihtError("PETIHT_ERROR", "Petiht did not send a price for photo restoration.")
        return {"tool": tool, "credits": credits, "usd": usd, "source": "ai/quick-post/config",
                "maxWords": int(d.get("max_words") or 50), "balance": _num(d.get("ai_gen_credits"))}
    if tool == "image":
        tier = options.get("tier", "standard")
        if tier not in IMAGE_TIERS:
            raise PetihtError("BAD_REQUEST", "Choose the standard or the high quality picture.")
        d = client.get("ai/goat/config").get("data") or {}
        if d.get("enabled") is False:
            raise PetihtError("PETIHT_ERROR", "Petiht has turned picture making off for now.")
        t = next((x for x in d.get("image_tiers") or [] if isinstance(x, dict) and x.get("id") == tier), None)
        credits, usd = (_num(t.get("cost_agc")), _num(t.get("cost"))) if t else (None, None)
        if credits is None:
            raise PetihtError("PETIHT_ERROR", "Petiht did not send a price for a picture.")
        return {"tool": tool, "credits": credits, "usd": usd, "source": "ai/goat/config",
                "options": {"tier": tier}, "balance": _num(d.get("ai_gen_credits"))}
    if tool in ("video", "telenovela"):
        dur, res = video_options(options)
        d = client.get("ai/telenovela/config").get("data") or {}
        table = d.get("costs_by_duration") or {}
        credits = _num((table.get(str(dur)) or {}).get(res))
        if credits is None:
            raise PetihtError("PETIHT_ERROR", f"Petiht did not send a price for a {dur} s {res} video.")
        return {"tool": tool, "credits": credits, "usd": None, "source": "ai/telenovela/config",
                "options": {"duration": dur, "resolution": res}, "balance": _num(d.get("video_credits"))}
    if tool == "skill":
        slug = options.get("slug")
        d = client.get("ai/skills/catalog").get("data") or {}
        skill = next((s for s in d.get("skills") or [] if isinstance(s, dict) and s.get("slug") == slug), None)
        if not skill:
            raise PetihtError("NOT_FOUND", "That skill is not available on Petiht right now.")
        credits = _num(skill.get("cost_credits"))
        if credits is None:
            raise PetihtError("PETIHT_ERROR", "Petiht did not send a price for this skill.")
        return {"tool": tool, "credits": credits, "usd": None, "source": "ai/skills/catalog",
                "options": {"slug": slug}, "balance": _num(d.get("balance")), "skill": skill}
    raise PetihtError("BAD_REQUEST", f"No price for {tool!r}.")


def same_price(a: float, b: float) -> bool:
    return abs(float(a) - float(b)) <= TOLERANCE


def confirm(client: PetihtClient, tool: str, options: dict[str, Any] | None, confirm_price: Any) -> dict[str, Any]:
    """Fresh Petiht quote, only if it equals the confirmed price. Call right before a paid call."""
    confirmed = _num(confirm_price)
    if confirmed is None:
        q = quote(client, tool, options)
        raise PetihtError(
            "CONFIRM_PRICE_REQUIRED",
            f"Petiht's price is {q['credits']:g} credits. Confirm this price to start.",
            extra={"price": q["credits"], "usd": q.get("usd")},
        )
    q = quote(client, tool, options)
    if not same_price(q["credits"], confirmed):
        raise PetihtError(
            "PRICE_CHANGED",
            f"Petiht's price is now {q['credits']:g} credits (you confirmed {confirmed:g}). Nothing was charged.",
            extra={"price": q["credits"], "usd": q.get("usd"), "confirmed": confirmed},
        )
    return q
