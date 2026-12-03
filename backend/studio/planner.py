"""Content Crew planner without AI (content-crew CC1.3).

"Plan my shop's week: 3 photos and 2 short videos for Boutik Lakay" → items with a
tool, a prompt, a length and shape, a Kreyòl caption, a caption in the user's
language, and a day. The Kiro Crew agent can write better items itself and save them
with the MCP tool `petiht_plan_content`; this planner is the free, instant version the
page uses, and the fallback.
"""
from __future__ import annotations

import re
from typing import Any

from .router import fold

DAYS = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")
DAY_NAMES = {
    "en": ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"),
    "fr": ("lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"),
    "ht": ("lendi", "madi", "mèkredi", "jedi", "vandredi", "samdi", "dimanch"),
}
MAX_ITEMS = 14
_NUM = {
    # en
    "one": 1, "a": 1, "an": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7,
    # fr
    "un": 1, "une": 1, "deux": 2, "trois": 3, "quatre": 4, "cinq": 5, "sept": 7,
    # ht (folded: "kat" = 4, "senk" = 5, "sis" = 6, "set" = 7)
    "yon": 1, "de": 2, "twa": 3, "kat": 4, "senk": 5, "sis": 6, "set": 7,
}
_PHOTO = r"(?:photos?|pictures?|images?|posts? photo|fotos?|imaj)"
_VIDEO = r"(?:videos?|videyo|clips?|reels?)"
_NUMBER = r"(\d{1,2}|" + "|".join(sorted(_NUM, key=len, reverse=True)) + r")"

PHOTO_THEMES = [
    ("the shop front, welcoming, morning light", "Devan boutik la", "Our shop front", "Notre boutique"),
    ("a close-up of our best product on a clean table", "Pi bon pwodwi nou", "Our best product", "Notre meilleur produit"),
    ("a happy customer holding their purchase, smiling", "Kliyan kontan", "A happy customer", "Un client content"),
    ("a bright 'today's offer' visual with the product", "Òf jodi a", "Today's offer", "L'offre du jour"),
    ("behind the scenes: preparing orders with care", "Dèyè sèn nan", "Behind the scenes", "Les coulisses"),
    ("the product in everyday Haitian life, outdoors", "Nan lavi chak jou", "In everyday life", "Au quotidien"),
    ("a flat lay of several products, neatly arranged", "Tout bèl bagay nou yo", "All our good things", "Toutes nos belles choses"),
]
VIDEO_THEMES = [
    ("a slow walk through the shop, showing the shelves and products", "Vin vizite boutik la", "Come visit the shop", "Venez visiter la boutique"),
    ("the owner greets customers in Haitian Creole and smiles at the camera", "Bonjou tout moun!", "Hello everyone!", "Bonjour à tous !"),
    ("today's special: the product turns slowly, close-up, warm light", "Espesyal jodi a", "Today's special", "La spéciale du jour"),
    ("a customer receives their order with joy", "Lè kòmand rive", "When the order arrives", "Quand la commande arrive"),
]
CTA = {"ht": "Pase wè nou oswa ekri nou!", "en": "Come see us or message us!", "fr": "Passez nous voir ou écrivez-nous !"}


def _count(t: str, kind: str) -> int:
    m = re.search(_NUMBER + r"\s+(?:[a-z\-]+\s+){0,2}" + kind, t)
    if not m:
        return 0
    v = m.group(1)
    return int(v) if v.isdigit() else _NUM.get(v, 0)


def _shop(text: str) -> str:
    # "for Boutik Lakay", "pou Boutik Lakay", "pour Boutik Lakay" (keep the user's casing)
    m = re.search(r"\b(?:for|pou|pour)\s+((?:[A-ZÀ-Ý][\w'’\-]*\s?){1,4})", text)
    return m.group(1).strip(" .,!") if m else ""


def parse(text: str) -> dict[str, Any]:
    t = fold(text)
    photos, videos = _count(t, _PHOTO), _count(t, _VIDEO)
    if not photos and not videos:
        if re.search(_VIDEO, t):
            videos = 1
        if re.search(_PHOTO, t) or not videos:
            photos = photos or 3
    short = bool(re.search(r"\b(short|courte?s?|kout|ti)\b", t))
    m = re.search(r"\b(5|8|10|15)\s*(?:s|sec|seconds?|secondes?|segonn)\b", t)
    duration = int(m.group(1)) if m else (8 if short else 10)
    return {"photos": min(photos, MAX_ITEMS), "videos": min(videos, MAX_ITEMS), "duration": duration, "shop": _shop(text)}


def build(text: str, brand: dict[str, Any], lang: str = "en") -> dict[str, Any]:
    """A plan from a request and the Brand kit. lang: the user's language (en, fr, ht)."""
    p = parse(text)
    shop = p["shop"] or brand.get("name") or ""
    slogan = brand.get("slogan") or ""
    style = brand.get("style") or ""
    colors = ", ".join(brand.get("colors") or [])
    style_bits = ". ".join(b for b in (f"Style: {style}" if style else "", f"Brand colours: {colors}" if colors else "") if b)
    # Alternate photos and videos through the week, then the rest of the larger kind.
    kinds: list[str] = []
    np_, nv = p["photos"], p["videos"]
    while np_ or nv:
        if np_:
            kinds.append("photo")
            np_ -= 1
        if nv:
            kinds.append("video")
            nv -= 1
    kinds = kinds[:MAX_ITEMS]
    items = []
    pi = vi = 0
    for n, kind in enumerate(kinds):
        if kind == "photo":
            theme, ht, en, fr = PHOTO_THEMES[pi % len(PHOTO_THEMES)]
            pi += 1
        else:
            theme, ht, en, fr = VIDEO_THEMES[vi % len(VIDEO_THEMES)]
            vi += 1
        who = f" for {shop}" if shop else ""
        prompt = f"{theme[0].upper()}{theme[1:]}{who}. {style_bits}".strip().rstrip(".") + "."
        name = f"{shop}: " if shop else ""
        tail = f" {slogan}" if slogan else ""
        captions = {
            "ht": f"{name}{ht}!{tail} {CTA['ht']}".strip(),
            "en": f"{name}{en}!{tail} {CTA['en']}".strip(),
            "fr": f"{name}{fr} !{tail} {CTA['fr']}".strip(),
        }
        day = DAYS[(n * 7 // len(kinds)) % 7] if len(kinds) <= 7 else DAYS[n % 7]
        item = {
            "tool": kind, "prompt": prompt[:1500], "captionHt": captions["ht"][:400],
            "caption": captions[lang if lang in ("en", "fr") else "en"][:400] if lang != "ht" else "", "day": day,
        }
        if kind == "video":
            item.update(duration=p["duration"], aspect="9:16", resolution="360p")
        else:
            item.update(aspect="1:1", tier="standard")
        items.append(item)
    title = f"{shop} · week plan" if shop else "Week plan"
    return {"title": title[:120], "request": text[:600], "items": items}
