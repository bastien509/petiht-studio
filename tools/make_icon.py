"""Make assets/icon.png (256 px) and the header logo (ui/src/logo.ts, 96 px) from the
founder's Petiht logo in assets/brand/petiht-logo-128.png.

Needs Pillow (Kiro Crew's bundled Python has it). Run: python tools/make_icon.py
Until 2026-12-03 this script drew a sparkle icon; the app now uses the Petiht logo.
"""
from __future__ import annotations

import base64
import io
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "brand" / "petiht-logo-128.png"


def main() -> None:
    logo = Image.open(SRC).convert("RGBA")
    logo.resize((256, 256), Image.LANCZOS).save(ROOT / "assets" / "icon.png", optimize=True)
    buf = io.BytesIO()
    logo.resize((96, 96), Image.LANCZOS).save(buf, "PNG", optimize=True)
    data = base64.b64encode(buf.getvalue()).decode()
    (ROOT / "ui" / "src" / "logo.ts").write_text(
        "/** The Petiht logo (from the founder's artwork, 96 px), inlined so the header needs no extra request. */\n"
        f"export const LOGO_SRC = 'data:image/png;base64,{data}'\n",
        encoding="utf-8",
    )
    print("wrote assets/icon.png and ui/src/logo.ts")


if __name__ == "__main__":
    main()
