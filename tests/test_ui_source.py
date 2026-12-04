"""R12: the page's sources and assets: no purple, i18n complete, layout rules, built bundle current.
The real-browser check (ui/test/layout.test.mjs) runs here too when Chrome or Edge and ui/node_modules exist."""
import colorsys
import json
import re
import shutil
import struct
import subprocess
import zlib
from pathlib import Path

import pytest

from conftest import APP_ROOT

UI = APP_ROOT / "ui"
SRC = UI / "src"
BROWSERS = [
    Path("C:/Program Files/Google/Chrome/Application/chrome.exe"),
    Path("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"),
    Path("/usr/bin/google-chrome"),
    Path("/usr/bin/chromium"),
]


def is_purple(r: int, g: int, b: int) -> bool:
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
    return 255 <= h * 360 <= 335 and s > 0.25 and 0.08 < l < 0.95


def hexes(text: str):
    for m in re.finditer(r"#([0-9a-fA-F]{6})\b", text):
        v = m.group(1)
        yield m.group(0), tuple(int(v[i : i + 2], 16) for i in (0, 2, 4))


def source_files():
    for p in list(SRC.rglob("*")) + list((UI / "test").glob("*.*")):
        if p.is_file() and p.suffix in (".ts", ".tsx", ".json", ".html", ".mjs", ".css"):
            yield p


def test_no_purple_in_any_source_color():
    for p in list(source_files()) + [UI / "dist" / "index.mjs"]:
        text = p.read_text(encoding="utf-8")
        bad = [h for h, rgb in hexes(text) if is_purple(*rgb)]
        assert not bad, f"{p.name}: {bad}"
        if p.is_relative_to(SRC) or p.parent.name == "dist":
            # Named CSS colors too, in what ships (the tests themselves talk about purple).
            assert not re.search(r"\b(purple|violet|magenta|indigo|fuchsia|orchid|plum|lavender)\b", text, re.I), p.name


def test_design_colors_are_the_haiti_palette():
    theme = (SRC / "theme.ts").read_text(encoding="utf-8")
    for c in ("#D21034", "#F5C518", "#00209F"):
        assert c in theme
    # Red belongs to the Make button only: every CSS rule that uses Haiti red (as ${C.red} or as #D21034,
    # for example the Halloween blood drip under Make) has `.ps-make` in its selector.
    assert ".ps-make { background: ${C.red}; border-color: ${C.red}" in theme
    css = theme[theme.index("const baseSheet"):]
    red_rules = [(sel.strip(), body) for sel, body in re.findall(r"([^{}]+)\{([^{}]*)\}", css)
                 if "${C.red}" in body or "#d21034" in body.lower()]
    assert red_rules, "no rule uses Haiti red"
    for sel, _ in red_rules:
        assert ".ps-make" in sel, f"Haiti red used outside the Make button: {sel}"
    for p in SRC.rglob("*.tsx"):
        text = p.read_text(encoding="utf-8")
        assert "C.red" not in text and "#d21034" not in text.lower(), f"Haiti red used outside the Make button in {p.name}"


def test_petiht_look_is_the_default_and_halloween_only_behind_the_switch():
    """spec halloween-theme HW12-HW14: Petiht's own palette first; no Halloween part without the Settings switch."""
    theme = (SRC / "theme.ts").read_text(encoding="utf-8")
    for name, value in (("page", "#0F1216"), ("panel", "#171B21"), ("panel2", "#1E232B"), ("border", "#2C333D"), ("text", "#F2F4F7"),
                        ("muted", "#B9C0CA"), ("yellow", "#F5C518"), ("red", "#D21034"), ("light", "#F4F6FB"), ("blue", "#00209F"), ("ok", "#8FE3A1")):
        everyday = theme[theme.index("const EVERYDAY = {"):theme.index("const HAUNTED")]
        assert f"  {name}: '{value}'," in everyday, name
    assert "export let C: Palette = EVERYDAY" in theme
    assert "return baseSheet() + (halloween ? halloweenSheet() : '')" in theme
    base = theme[theme.index("const baseSheet"):theme.index("const halloweenSheet")]
    assert ".ps-hw" not in base and "ps-rise" not in base and "Georgia" not in base
    page = (SRC / "StudioPage.tsx").read_text(encoding="utf-8")
    assert "const hw = status?.halloween === true" in page
    for part in ("<HauntedScene", "<GhostParticles", "<HeaderBats", "<MakeDrip", "<LogoHat"):
        for line in [l for l in page.splitlines() if part in l and "import" not in l]:
            assert "hw &&" in line or line.strip().startswith(part) and "hw ?" in page, (part, line)
    for p in SRC.glob("*.ts*"):
        assert "HALLOWEEN" not in p.read_text(encoding="utf-8"), p.name


def _png_pixels(path: Path):
    data = path.read_bytes()
    assert data[:8] == b"\x89PNG\r\n\x1a\n"
    pos, idat, w, h, ctype = 8, b"", 0, 0, 0
    while pos < len(data):
        n, kind = struct.unpack(">I4s", data[pos : pos + 8])
        chunk = data[pos + 8 : pos + 8 + n]
        if kind == b"IHDR":
            w, h, _, ctype = struct.unpack(">IIBB", chunk[:10])
        elif kind == b"IDAT":
            idat += chunk
        pos += 12 + n
    bpp = {6: 4, 2: 3}[ctype]
    raw = zlib.decompress(idat)
    stride = w * bpp
    prev = bytearray(stride)
    out = []
    for y in range(h):
        f = raw[y * (stride + 1)]
        line = bytearray(raw[y * (stride + 1) + 1 : (y + 1) * (stride + 1)])
        for i in range(stride):
            a = line[i - bpp] if i >= bpp else 0
            b = prev[i]
            c = prev[i - bpp] if i >= bpp else 0
            if f == 1:
                line[i] = (line[i] + a) & 255
            elif f == 2:
                line[i] = (line[i] + b) & 255
            elif f == 3:
                line[i] = (line[i] + (a + b) // 2) & 255
            elif f == 4:
                p_ = a + b - c
                pa, pb, pc = abs(p_ - a), abs(p_ - b), abs(p_ - c)
                line[i] = (line[i] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        out.append(bytes(line))
        prev = line
    return w, h, bpp, out


# The real dashboard screenshots (docs/img/app-*.png) show Kiro Crew's own window around the app: its top bar
# (0-43 px) and its left sidebar (0-231 px), at the dashboard's 100% zoom. Kiro Crew's purple (its logo, the
# selected sidebar item, the notification badge) is there, not in the app, so only the app's area is checked.
KIRO_CREW_TOP_BAR = 44
KIRO_CREW_SIDEBAR = 232


def _app_area(png: Path) -> tuple[int, int]:
    """Where the app's own area starts in a screenshot: (x0, y0)."""
    return (KIRO_CREW_SIDEBAR, KIRO_CREW_TOP_BAR) if png.name.startswith("app-") else (0, 0)


@pytest.mark.parametrize("png", [APP_ROOT / "assets" / "icon.png", *sorted((APP_ROOT / "docs" / "img").glob("*.png"))], ids=lambda p: p.name)
def test_no_purple_pixels(png):
    w, h, bpp, rows = _png_pixels(png)
    x0, y0 = _app_area(png)
    purple = 0
    for y in range(y0, h, 2):
        row = rows[y]
        for x in range(x0, w, 2):
            px = row[x * bpp : x * bpp + 3]
            if (bpp == 3 or row[x * bpp + 3] > 128) and is_purple(*px):
                purple += 1
    assert purple == 0, f"{png.name}: {purple} purple pixels"


def test_icon_is_the_petiht_logo():
    # Since 2026-12-03 the icon is the founder's Petiht logo (assets/brand/), made by tools/make_icon.py.
    w, h, bpp, rows = _png_pixels(APP_ROOT / "assets" / "icon.png")
    assert (w, h) == (256, 256) and (APP_ROOT / "assets" / "brand" / "petiht-logo-128.png").is_file()
    opaque = [rows[y][x * bpp : x * bpp + 3] for y in range(0, h, 4) for x in range(0, w, 4) if rows[y][x * bpp + 3] > 200]
    # The logo's own colors: Haiti blue and the gold ring are both there.
    assert any(b > 120 and b > r + 60 for r, g, b in opaque), "no blue in the icon"
    assert any(r > 180 and g > 140 and b < 90 for r, g, b in opaque), "no gold in the icon"


def test_no_tailwind_arbitrary_values():
    # The dashboard's CSS may not contain classes like min-h-[44px]; the page uses inline styles.
    for p in SRC.rglob("*.tsx"):
        hits = re.findall(r'className="[^"]*\b[a-z-]+-\[[^\]]+\]', p.read_text(encoding="utf-8"))
        assert not hits, f"{p.name}: {hits}"


def test_scroll_area_is_a_content_sized_grid():
    src = (SRC / "StudioPage.tsx").read_text(encoding="utf-8")
    assert 'data-testid="ps-scroll" style={SCROLL_STYLE}' in src
    block = src[src.index("const SCROLL_STYLE") : src.index("} as const", src.index("const SCROLL_STYLE"))]
    assert "overflowY: 'auto'" in block and "display: 'grid'" in block and "gridAutoRows: 'max-content'" in block


def test_i18n_catalogs_have_the_same_keys_and_placeholders():
    cats = {l: json.loads((SRC / "i18n" / f"{l}.json").read_text(encoding="utf-8")) for l in ("en", "ht", "fr")}
    assert set(cats["en"]) == set(cats["ht"]) == set(cats["fr"])
    for k, v in cats["en"].items():
        want = set(re.findall(r"\{(\w+)\}", v))
        for l in ("ht", "fr"):
            assert set(re.findall(r"\{(\w+)\}", cats[l][k])) == want, f"{l}:{k}"
            assert cats[l][k].strip(), f"{l}:{k} empty"


def test_every_key_the_page_uses_exists():
    en = json.loads((SRC / "i18n" / "en.json").read_text(encoding="utf-8"))
    used = set()
    for p in SRC.glob("*.tsx"):
        text = p.read_text(encoding="utf-8")
        used |= set(re.findall(r"\bt\('([a-zA-Z0-9_.-]+)'", text))
        used |= set(re.findall(r"key: '([a-zA-Z0-9_.-]+)'", text))
    missing = sorted(k for k in used if k not in en)
    assert not missing, missing
    # Every job state and every backend error code the page can show has words.
    for state in ("queued", "uploading", "checking-price", "generating", "polling", "downloading", "done", "failed", "unknown", "partly-done"):
        assert f"state.{state}" in en
    for code in ("NOT_CONFIGURED", "NOT_SIGNED_IN", "PETIHT_UNREACHABLE", "NOT_ENOUGH_CREDITS", "PRICE_CHANGED",
                 "CONFIRM_PRICE_REQUIRED", "UNKNOWN", "GENERATION_FAILED", "BAD_API_KEY"):
        assert f"err.{code}" in en


# The only petiht.com addresses the page may name: the Terms and the Privacy Policy, as links the user
# opens in the browser from the Create account form (spec registration RG1.2). Never fetched by the page.
BROWSER_LINKS = ("https://petiht.com/static/terms", "https://petiht.com/static/privacy")


def test_page_never_names_petiht_com_as_a_fetch_target():
    for p in SRC.rglob("*.ts*"):
        text = p.read_text(encoding="utf-8")
        rest = text.replace("https on petiht.com", "").replace("petiht.com/apis/php", "")
        if p.name == "signup.tsx":
            for url in BROWSER_LINKS:
                rest = rest.replace(url, "")
        assert "petiht.com" not in rest, p.name
        assert not re.search(r"fetch\(\s*['\"`]https?://", text), p.name
    # The two links are plain browser links: opened in a new tab, without the page's referrer, never passed to the API.
    su = (SRC / "signup.tsx").read_text(encoding="utf-8")
    assert su.count("TERMS_URL") == 2 and su.count("PRIVACY_URL") == 2
    for name in ("TERMS_URL", "PRIVACY_URL"):
        assert re.search(r'<a href=\{' + name + r'\} target="_blank" rel="noopener noreferrer"', su), name
    assert "studio.raw" not in su and "fetch(" not in su


def test_password_is_cleared_from_the_page_after_sending():
    src = (SRC / "StudioPage.tsx").read_text(encoding="utf-8")
    assert "setPassword('') // never kept in the page after sending" in src


def test_built_bundle_is_current():
    dist = (UI / "dist" / "index.mjs").read_text(encoding="utf-8")
    assert 'gridAutoRows: "max-content"' in dist
    assert "data-testid" in dist and "ps-make" in dist, "rebuild ui/ (npm run build)"


@pytest.mark.browser
@pytest.mark.skipif(not any(p.exists() for p in BROWSERS), reason="no Chrome or Edge")
@pytest.mark.skipif(not (UI / "node_modules" / "vite").exists(), reason="run npm install in ui/")
def test_layout_in_a_real_browser():
    node = shutil.which("node.exe") or shutil.which("node")
    assert node, "node not found"
    r = subprocess.run([node, "test/layout.test.mjs"], cwd=UI, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=240)
    assert r.returncode == 0, r.stdout + r.stderr
    assert "layout test: passed" in r.stdout
