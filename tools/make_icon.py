"""Draw assets/icon.png: a Haiti blue rounded square with a yellow four-point sparkle.

Standard library only (zlib + struct). 256 x 256 RGBA, 4x supersampled edges.
Colors: Haiti blue #00209F, yellow #F5C518, a small red #D21034 dot. No purple.
Run: python tools/make_icon.py
"""
from __future__ import annotations

import math
import struct
import zlib
from pathlib import Path

SIZE = 256
SS = 4  # supersampling per axis
BLUE = (0x00, 0x20, 0x9F)
YELLOW = (0xF5, 0xC5, 0x18)
RED = (0xD2, 0x10, 0x34)


def inside_rounded_square(x: float, y: float, r: float = 56.0) -> bool:
    m = 8.0
    lo, hi = m, SIZE - m
    if x < lo or x > hi or y < lo or y > hi:
        return False
    cx = min(max(x, lo + r), hi - r)
    cy = min(max(y, lo + r), hi - r)
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r


def inside_sparkle(x: float, y: float, cx: float, cy: float, R: float) -> bool:
    """Four-point star: |dx|^p + |dy|^p <= R^p with p < 1 gives concave sides."""
    dx, dy = abs(x - cx) / R, abs(y - cy) / R
    p = 0.5
    return dx**p + dy**p <= 1.0


def pixel(x: float, y: float) -> tuple[int, int, int, int]:
    if not inside_rounded_square(x, y):
        return (0, 0, 0, 0)
    if inside_sparkle(x, y, 120, 132, 82):
        return (*YELLOW, 255)
    if inside_sparkle(x, y, 190, 66, 28):
        return (*YELLOW, 255)
    d = math.hypot(x - 194, y - 196)
    if d <= 13:
        return (*RED, 255)
    if d <= 18:
        # A yellow ring keeps red from touching blue: their anti-aliased blend is purple.
        return (*YELLOW, 255)
    return (*BLUE, 255)


def render() -> bytes:
    rows = bytearray()
    for py in range(SIZE):
        rows.append(0)  # filter: none
        for px in range(SIZE):
            acc = [0, 0, 0, 0]
            for sy in range(SS):
                for sx in range(SS):
                    r, g, b, a = pixel(px + (sx + 0.5) / SS, py + (sy + 0.5) / SS)
                    acc[0] += r * a
                    acc[1] += g * a
                    acc[2] += b * a
                    acc[3] += a
            n = SS * SS
            alpha = acc[3] / n
            if acc[3]:
                rows += bytes((round(acc[0] / acc[3]), round(acc[1] / acc[3]), round(acc[2] / acc[3]), round(alpha)))
            else:
                rows += b"\0\0\0\0"
    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)
    ihdr = struct.pack(">IIBBBBB", SIZE, SIZE, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(rows), 9)) + chunk(b"IEND", b"")


def main() -> None:
    out = Path(__file__).resolve().parent.parent / "assets" / "icon.png"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(render())
    print(f"wrote {out} ({out.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
