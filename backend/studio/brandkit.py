"""Brand kit: a shop's name, logo, colours, slogan and preferred style, kept on this computer only.

Nothing here is sent to Petiht except the text ``suffix()`` adds to a prompt when the
user turns the Brand kit toggle on. The logo stays local (Petiht's restore and video
endpoints take one photo, which is the user's own).
"""
from __future__ import annotations

import re
from typing import Any

from .petiht import PetihtError
from .store import DataStore

HEX = re.compile(r"^#[0-9A-Fa-f]{6}$")
LIMITS = {"name": 60, "slogan": 120, "style": 120}


def _clean(v: Any, n: int) -> str:
    s = v if isinstance(v, str) else ""
    s = re.sub(r"[\x00-\x1f\x7f]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()[:n]


class BrandKit:
    def __init__(self, store: DataStore) -> None:
        self.store = store

    @property
    def path(self):
        return self.store.root / "brandkit.json"

    def get(self) -> dict[str, Any]:
        b = self.store.read_json(self.path, {})
        b = b if isinstance(b, dict) else {}
        logo = b.get("logo")
        return {
            "name": _clean(b.get("name"), 60),
            "slogan": _clean(b.get("slogan"), 120),
            "style": _clean(b.get("style"), 120),
            "colors": [c for c in b.get("colors", []) if isinstance(c, str) and HEX.match(c)][:5],
            "hasLogo": bool(logo and (self.store.brand_dir / f"logo.{logo}").is_file()),
        }

    def save(self, data: dict[str, Any], logo: tuple[str, bytes] | None = None) -> dict[str, Any]:
        colors = data.get("colors", [])
        if not isinstance(colors, list) or len(colors) > 5 or not all(isinstance(c, str) and HEX.match(c) for c in colors):
            raise PetihtError("BAD_REQUEST", "Colours are up to five codes like #00209F.")
        current = self.store.read_json(self.path, {}) or {}
        out = {k: _clean(data.get(k), n) for k, n in LIMITS.items()}
        out["colors"] = [c.upper() for c in colors]
        out["logo"] = current.get("logo")
        if logo:
            kind, raw = logo
            for old in self.store.brand_dir.glob("logo.*"):
                old.unlink()
            (self.store.brand_dir / f"logo.{kind}").write_bytes(raw)
            out["logo"] = kind
        elif data.get("removeLogo") is True:
            for old in self.store.brand_dir.glob("logo.*"):
                old.unlink()
            out["logo"] = None
        self.store.write_json(self.path, out)
        return self.get()

    def logo_path(self):
        b = self.store.read_json(self.path, {}) or {}
        p = self.store.brand_dir / f"logo.{b.get('logo')}"
        if not b.get("logo") or not p.is_file():
            raise PetihtError("NOT_FOUND", "No logo saved.")
        return p

    def suffix(self) -> str:
        b = self.get()
        parts = []
        if b["name"]:
            parts.append(f"Brand: {b['name']}.")
        if b["slogan"]:
            parts.append(f'Slogan: "{b["slogan"]}".')
        if b["colors"]:
            parts.append("Brand colours: " + ", ".join(b["colors"]) + ".")
        if b["style"]:
            parts.append(f"Style: {b['style']}.")
        return " ".join(parts)

    def apply(self, prompt: str, use: bool) -> str:
        prompt = (prompt or "").strip()
        s = self.suffix() if use else ""
        return f"{prompt} {s}".strip() if s else prompt
