"""Command-bar keyword routing in Kreyòl, French and English (R7). No AI.

``route(text)`` folds accents and case, scores each tool by the keywords it finds
(phrases count more than single words), and returns the best tool, or None when
nothing matched. Hints pulled from the text: a duration ("10 second", "10 secondes",
"10 segonn", "10s"), an aspect ("portrait", "landscape", "square" and their
French/Kreyòl words), a resolution ("720p").
"""
from __future__ import annotations

import re
import unicodedata
from typing import Any

TOOLS = ("restore", "video", "telenovela", "skills", "brandkit", "plan", "schedules", "archive", "room")

# Accent-free, lowercase. Phrases (with a space) weigh 3, words weigh 2, weak words 1.
KEYWORDS: dict[str, dict[str, list[str]]] = {
    "restore": {
        "strong": [
            # English
            "restore", "restoration", "repair", "old photo", "old picture", "damaged", "scratched", "faded",
            "fix my photo", "fix the photo", "fix this photo", "colorize", "colourise", "colorise", "enhance",
            "grandma", "grandmother", "grandpa", "grandfather", "grandma's", "grandpa's",
            # French
            "restaurer", "restaure", "restauration", "reparer", "vieille photo", "ancienne photo", "abimee", "abime",
            "rayee", "jaunie", "grand-mere", "grand mere", "grand-pere", "grand pere", "ameliorer", "coloriser",
            # Kreyòl
            "restore foto", "repare", "ranje foto", "ranje", "vye foto", "ansyen foto", "foto ansyen", "granme", "grann",
            "granpe", "gran papa", "gran manman", "netwaye foto", "foto gate", "remete foto",
        ],
        "weak": ["photo", "picture", "foto", "portrait", "family", "famille", "fanmi", "fix", "clean"],
    },
    "video": {
        "strong": [
            "video", "videos", "clip", "reel", "animate", "animation", "make it move", "moving", "seconds", "second",
            "secondes", "seconde", "videyo", "videyo kreyol", "fe l bouje", "fe li bouje", "mouvman", "segonn",
            "anime", "animer", "film", "tiktok", "short",
        ],
        "weak": ["shop", "boutique", "boutik", "store", "magasin", "product", "produit", "pwodwi", "ad", "pub", "piblisite"],
    },
    "telenovela": {
        "strong": [
            "telenovela", "novela", "episode", "episodes", "epizod", "series", "serie", "seri", "feyton", "soap",
            "cast", "casting", "character", "characters", "personnage", "personnages", "pesonaj", "story", "histoire",
            "istwa", "drama", "drame", "dram", "next episode", "nouvel episode", "nouvo epizod",
        ],
        "weak": ["season", "saison", "sezon", "scene", "sen", "dialogue", "dyalog"],
    },
    "skills": {
        "strong": [
            "skill", "skills", "recipe", "recette", "reset", "one tap", "one-tap", "style", "styles", "filter", "filtre",
            "studio portrait", "headshot", "avatar", "cartoon", "dessin anime", "desen", "birthday", "anniversaire",
            "fet", "poster", "affiche", "afich", "flyer",
        ],
        "weak": ["template", "modele", "model", "selfie"],
    },
    # Content Crew: a plan of several posts for the week.
    "plan": {
        "strong": [
            "plan my week", "plan the week", "week of content", "content plan", "content calendar", "plan my shop",
            "planifie ma semaine", "planifier ma semaine", "plan de contenu", "semaine de contenu", "calendrier",
            "fe plan semen", "plan semen", "plan pou semen", "pwogram semen", "kontni pou semen",
        ],
        "weak": ["week", "semaine", "semen", "plan", "posts", "publications", "pibliyasyon"],
    },
    # Scheduled drops: the same thing again on some days at a time.
    "schedules": {
        "strong": [
            "every day", "every week", "every monday", "every tuesday", "every wednesday", "every thursday", "every friday",
            "every saturday", "every sunday", "each week", "schedule", "scheduled", "recurring",
            "chaque jour", "tous les jours", "chaque semaine", "chaque lundi", "chaque mardi", "chaque mercredi", "chaque jeudi",
            "chaque vendredi", "chaque samedi", "chaque dimanche", "tous les lundis", "programmer", "planifier chaque",
            "chak jou", "chak semen", "chak lendi", "chak madi", "chak mekredi", "chak jedi", "chak vandredi", "chak samdi",
            "chak dimanch", "pwograme", "tout lendi",
        ],
        "weak": [],
    },
    # Telenovela Writers' Room: a whole season.
    "room": {
        "strong": [
            "writers room", "writers' room", "writer's room", "series bible", "plan a season", "plan the season", "whole season",
            "season plan", "next season", "salle des auteurs", "bible de la serie", "toute une saison", "planifier la saison",
            "prochaine saison", "sal ekriven", "bib seri", "tout yon sezon", "plan sezon", "pwochen sezon", "nouvo sezon",
        ],
        "weak": ["season", "saison", "sezon"],
    },
    # Family Archive: a whole folder of old photos.
    "archive": {
        "strong": [
            "folder", "folders", "album", "albums", "family archive", "whole folder", "all my old photos", "box of photos",
            "dossier", "dossiers", "archives de famille", "toutes mes vieilles photos", "dosye", "albom", "achiv fanmi",
            "tout vye foto", "tout ansyen foto",
        ],
        "weak": [],
    },
    "brandkit": {
        "strong": [
            "brand kit", "brandkit", "brand", "branding", "logo", "slogan", "brand colors", "brand colours",
            "kit de marque", "marque", "charte", "couleurs de marque", "mak", "mak mwen", "koule mak", "koule boutik",
        ],
        "weak": ["colors", "colours", "couleurs", "koule", "identity", "identite"],
    },
}

# When scores tie, the more specific tool wins.
PRIORITY = ("schedules", "plan", "room", "archive", "telenovela", "brandkit", "restore", "video", "skills")

_DUR = re.compile(r"\b(5|8|10|15)\s*(?:-|\s)?\s*(?:s|sec|secs|second|seconds|seconde|secondes|segonn|sgonn)\b")
_RES = re.compile(r"\b(360|720|1080)\s*p\b")
_ASPECT = {
    "9:16": ["portrait", "vertical", "verticale", "vetikal", "story", "stories", "tiktok", "reel", "9:16"],
    "16:9": ["landscape", "paysage", "horizontal", "horizontale", "orizontal", "youtube", "16:9"],
    "1:1": ["square", "carre", "kare", "1:1"],
}


_DAY_WORDS = {
    "mon": ["monday", "mondays", "lundi", "lundis", "lendi"], "tue": ["tuesday", "tuesdays", "mardi", "mardis", "madi"],
    "wed": ["wednesday", "wednesdays", "mercredi", "mercredis", "mekredi"], "thu": ["thursday", "thursdays", "jeudi", "jeudis", "jedi"],
    "fri": ["friday", "fridays", "vendredi", "vendredis", "vandredi"], "sat": ["saturday", "saturdays", "samedi", "samedis", "samdi"],
    "sun": ["sunday", "sundays", "dimanche", "dimanches", "dimanch"],
}
_EVERY_DAY = ["every day", "each day", "daily", "chaque jour", "tous les jours", "chak jou", "tout jou"]
_TIME = re.compile(r"\b(?:at|a|vers)?\s*([01]?\d|2[0-3])\s*(?::|h|e(?=\b|\s))\s*([0-5]\d)?\s*(am|pm)?(?![\w:])")


_TIME_AMPM = re.compile(r"\b(1[0-2]|0?[1-9])()\s*(am|pm)\b")


def _schedule_hints(t: str) -> dict[str, Any]:
    out: dict[str, Any] = {}
    days = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
    if any(_has(t, w) for w in _EVERY_DAY):
        out["days"] = days
    else:
        found = [d for d in days if any(_has(t, w) for w in _DAY_WORDS[d])]
        if found:
            out["days"] = found
    m = _TIME.search(t) or _TIME_AMPM.search(t)
    if m:
        h, mm, ap = int(m.group(1)), int(m.group(2) or 0), m.group(3)
        if ap == "pm" and h < 12:
            h += 12
        if ap == "am" and h == 12:
            h = 0
        out["time"] = f"{h:02d}:{mm:02d}"
    return out


def fold(text: str) -> str:
    t = unicodedata.normalize("NFKD", text or "")
    t = "".join(ch for ch in t if not unicodedata.combining(ch)).lower()
    t = t.replace("\u2019", "'").replace("`", "'")
    return re.sub(r"\s+", " ", t).strip()


def _has(t: str, kw: str) -> bool:
    return re.search(r"(?<![\w])" + re.escape(kw) + r"(?![\w])", t) is not None


def route(text: str) -> dict[str, Any]:
    t = fold(text)[:500]
    scores = {tool: 0 for tool in TOOLS}
    matched: dict[str, list[str]] = {tool: [] for tool in TOOLS}
    if t:
        for tool, groups in KEYWORDS.items():
            for kw in groups["strong"]:
                if _has(t, kw):
                    scores[tool] += 3 if " " in kw else 2
                    matched[tool].append(kw)
            for kw in groups["weak"]:
                if _has(t, kw):
                    scores[tool] += 1
                    matched[tool].append(kw)
    hints: dict[str, Any] = {}
    m = _DUR.search(t)
    if m:
        hints["duration"] = int(m.group(1))
        scores["video"] += 2  # "a 10 second ..." is about a video
    r = _RES.search(t)
    if r:
        hints["resolution"] = f"{r.group(1)}p"
    for aspect, words in _ASPECT.items():
        if any(_has(t, w) for w in words):
            hints["aspect"] = aspect
            break
    best = max(scores.values())
    tool = None
    if any(_has(t, kw) for kw in KEYWORDS["schedules"]["strong"]):
        # "Every Monday at 8:00, make a promo video" asks for a schedule; the video is what it makes.
        tool = "schedules"
        hints.update(_schedule_hints(t))
    elif any(_has(t, kw) for kw in KEYWORDS["plan"]["strong"]):
        # "Plan my week: 3 photos and 2 videos" asks for a plan; the photos and videos are its content.
        tool = "plan"
    elif any(_has(t, kw) for kw in KEYWORDS["room"]["strong"]):
        # "Plan the season of my telenovela": the Writers' Room, not one episode.
        tool = "room"
    elif any(_has(t, kw) for kw in KEYWORDS["archive"]["strong"]) and scores["restore"] + scores["archive"] >= 2 and scores["video"] < 3:
        # "Restore grandma's folder of old photos": a folder of photos is the Family Archive.
        tool = "archive"
    elif best >= 2:
        tool = next(x for x in PRIORITY if scores[x] == best)
    return {"tool": tool, "scores": scores, "matched": matched.get(tool, []) if tool else [], "hints": hints}
