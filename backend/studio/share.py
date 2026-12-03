"""Share pages: one self-contained HTML page with only what the user chose (family-archive FA5; rule 14).

The page holds the chosen restored photos as `data:` images, the title, an intro and a
caption per photo. Nothing else: no prompt, no Petiht link, no username, no file path, no
id. It works offline, in Kiro Crew's artifact frame (`img-src data: blob:`,
`style-src 'unsafe-inline'`) and as a file sent to relatives.
"""
from __future__ import annotations

import base64
import html
import io
from pathlib import Path

from .petiht import PetihtError, sniff_image

MAX_BYTES = 20 * 1024 * 1024
MAX_SIDE = 1600
CTYPES = {"jpg": "image/jpeg", "png": "image/png", "webp": "image/webp", "gif": "image/gif"}

CSS = """
body{margin:0;font-family:system-ui,-apple-system,'Segoe UI',sans-serif;background:#F4F6FB;color:#121826}
header{background:#00209F;color:#fff;padding:28px 20px;border-bottom:6px solid #F5C518}
header h1{margin:0;font-size:28px}
header p{margin:8px 0 0;font-size:16px;line-height:1.5;max-width:760px}
main{display:grid;gap:18px;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));padding:20px;max-width:1200px;margin:0 auto}
figure{margin:0;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,.15)}
figure img{display:block;width:100%;height:auto}
figcaption{padding:10px 14px;font-size:15px;line-height:1.4}
footer{text-align:center;color:#3B4252;font-size:13px;padding:16px}
"""


def _small(raw: bytes) -> tuple[bytes, str]:
    """JPEG at most 1600 px when Pillow is there; else the file as it is."""
    kind = sniff_image(raw[:16])
    if not kind:
        raise PetihtError("BAD_IMAGE", "A chosen photo could not be read.")
    try:
        from PIL import Image, ImageOps
    except ImportError:
        return raw, CTYPES[kind]
    try:
        with Image.open(io.BytesIO(raw)) as im:
            im = ImageOps.exif_transpose(im).convert("RGB")
            im.thumbnail((MAX_SIDE, MAX_SIDE))
            out = io.BytesIO()
            im.save(out, "JPEG", quality=85, optimize=True)  # re-encoded: no EXIF, no location left in the file
            return out.getvalue(), "image/jpeg"
    except Exception:  # noqa: BLE001
        return raw, CTYPES[kind]


def build_season(title: str, room: dict, parts: list[str]) -> str:
    """Writers' Room season page (writers-room WR5): text only, the parts the user picked."""
    e = html.escape
    b = room["bible"]
    out = []
    if "bible" in parts:
        cast = "".join(f"<li><strong>{e(c['name'])}</strong> <code>{e(c['tag'])}</code>"
                       + (f" · {e(c['personality'])}" if c.get("personality") else "")
                       + (f" · <em>{e(c['voice'])}</em>" if c.get("voice") else "")
                       + (f"<br>{e(c['description'])}" if c.get("description") else "") + "</li>" for c in b["characters"])
        rules = "".join(f"<li>{e(x)}</li>" for x in b.get("rules") or [])
        out.append("<section><h2>Bible</h2>" + (f"<p>{e(b['logline'])}</p>" if b.get("logline") else "")
                   + (f"<p><strong>{e(b['setting'])}</strong></p>" if b.get("setting") else "")
                   + f"<ul>{cast}</ul>" + (f"<ol>{rules}</ol>" if rules else "") + "</section>")
    if "outlines" in parts or "scripts" in parts:
        eps = []
        for o in room["outlines"]:
            body = f"<h3>{o['n']}. {e(o['title'])}</h3>"
            if "outlines" in parts:
                body += (f"<p><em>{e(o['arc'])}</em></p>" if o.get("arc") else "") + f"<p>{e(o['idea'])}</p>"
            if "scripts" in parts and o.get("scene"):
                lines = "".join(f"<li><strong>{e(x['tag'])}</strong> {e(x['line'])}</li>" for x in o.get("lines") or [])
                body += f"<blockquote>{e(o['scene'])}</blockquote>" + (f"<ul class=\"lines\">{lines}</ul>" if lines else "")
            eps.append(f"<article>{body}</article>")
        out.append("<section><h2>Episodes</h2>" + "".join(eps) + "</section>")
    css = CSS + ("section{max-width:900px;margin:0 auto;padding:12px 20px}article{background:#fff;border-radius:12px;padding:12px 16px;"
                 "margin:12px 0;box-shadow:0 1px 3px rgba(0,0,0,.15)}blockquote{margin:8px 0;padding-left:12px;border-left:4px solid #F5C518}"
                 "ul.lines{list-style:none;padding:0}code{background:#E8ECF6;color:#00209F;padding:0 4px;border-radius:4px}")
    t = e(title)
    return ("<!doctype html><html lang=\"ht\"><head><meta charset=\"utf-8\">"
            "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">"
            f"<title>{t}</title><style>{css}</style></head><body><header><h1>{t}</h1></header>{''.join(out)}"
            "<footer>Petiht Studio · Writers' Room</footer></body></html>")


def build_page(title: str, intro: str, photos: list[tuple[Path, str]], footer: str) -> str:
    parts, size = [], 0
    for path, caption in photos:
        data, ctype = _small(path.read_bytes())
        size += len(data) * 4 // 3
        if size > MAX_BYTES:
            raise PetihtError("TOO_LARGE", "The page would be larger than 20 MB. Choose fewer photos.")
        cap = html.escape(caption)
        parts.append(f'<figure><img src="data:{ctype};base64,{base64.b64encode(data).decode("ascii")}" alt="{cap}">'
                     + (f"<figcaption>{cap}</figcaption>" if caption else "") + "</figure>")
    t = html.escape(title)
    intro_html = f"<p>{html.escape(intro)}</p>" if intro else ""
    return ("<!doctype html><html lang=\"ht\"><head><meta charset=\"utf-8\">"
            "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">"
            f"<title>{t}</title><style>{CSS}</style></head><body>"
            f"<header><h1>{t}</h1>{intro_html}</header><main>{''.join(parts)}</main>"
            f"<footer>{html.escape(footer)}</footer></body></html>")
