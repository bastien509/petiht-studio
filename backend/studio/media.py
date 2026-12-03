"""Gallery media: the full file and a small preview for every item, local or from Petiht (R14).

Ids:  cr-<16 hex>    a local creation (data/creations/)
      pp-<id>        a video in the Petiht gallery (ai/petiht-pro/gallery)
      sk-<run>-<i>   a picture in the Petiht skills gallery (ai/skills/gallery)

Petiht media is downloaded once into data/cache/media/ through PetihtClient.download
(https on Petiht hosts only, no Petiht headers, size-capped) and served from there;
the page never loads a Petiht URL. Previews (data/cache/thumbs/<id>.jpg) are JPEGs of
at most 480 px. Pillow and ffmpeg are optional: Kiro Crew's Python bundles Pillow;
ffmpeg is used only when it is on PATH.

The gateway stops a proxied request after 30 s, body included, so a download that is
not done after WAIT seconds answers MediaPreparing (202) and keeps going in the
background; the page asks again.
"""
from __future__ import annotations

import hashlib
import logging
import os
import re
import shutil
import subprocess
import threading
import time
from pathlib import Path
from typing import Any, Callable

from .creations import Creations
from .petiht import PetihtClient, PetihtError, sniff_media
from .store import DataStore

try:  # optional, bundled with Kiro Crew's Python
    from PIL import Image, ImageOps

    Image.MAX_IMAGE_PIXELS = 64_000_000
except Exception:  # noqa: BLE001
    Image = None  # type: ignore[assignment]
    ImageOps = None  # type: ignore[assignment]

log = logging.getLogger("petiht-studio.media")

MEDIA_ID = r"cr-[0-9a-f]{16}|pp-\d{1,12}|sk-\d{1,12}-\d{1,2}"
_MEDIA_ID = re.compile(rf"^(?:{MEDIA_ID})$")
THUMB_PX = 480
WAIT = 20.0
MAX_MEDIA = 300 * 1024 * 1024
CACHE_BUDGET = 2 * 1024 * 1024 * 1024
FAIL_MEMORY = 30.0
CARD_BG = (0x17, 0x1B, 0x21)
VIDEO_EXT = {"mp4", "mov", "webm"}


class MediaPreparing(Exception):
    """The download is still running; ask again."""


def ffmpeg_path() -> str | None:
    return shutil.which("ffmpeg")


class Media:
    def __init__(self, store: DataStore, creations: Creations, client: Callable[[], PetihtClient], *, wait: float = WAIT) -> None:
        self.store = store
        self.creations = creations
        self._client = client
        self.wait = wait
        self.max_media = MAX_MEDIA
        self.budget = CACHE_BUDGET
        self.media_dir = store.root / "cache" / "media"
        self.thumb_dir = store.root / "cache" / "thumbs"
        self.media_dir.mkdir(parents=True, exist_ok=True)
        self.thumb_dir.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._running: dict[str, threading.Event] = {}
        self._failed: dict[str, tuple[float, PetihtError]] = {}

    # -- lookup -------------------------------------------------------------
    def _check(self, mid: str) -> None:
        if not isinstance(mid, str) or not _MEDIA_ID.match(mid):
            raise PetihtError("NOT_FOUND", "That item is not here.")

    def _item(self, mid: str) -> dict[str, Any]:
        """{kind, local: Path|None, url: str|None, poster: str|None} for an id."""
        self._check(mid)
        if mid.startswith("cr-"):
            meta = self.creations.get(mid)
            try:
                local = self.creations.file_path(mid)
            except PetihtError:
                local = None
            return {"kind": meta["kind"], "local": local, "url": meta.get("remoteUrl"), "poster": meta.get("posterUrl")}
        items, _ = self.creations.remote()
        it = next((i for i in items if i["id"] == mid), None)
        if it is None:
            items, _ = self.creations.remote(force=True)
            it = next((i for i in items if i["id"] == mid), None)
        if it is None:
            raise PetihtError("NOT_FOUND", "That item is no longer in your Petiht gallery.")
        return {"kind": it["kind"], "local": None, "url": it["remoteUrl"], "poster": it.get("posterUrl")}

    # -- cache ----------------------------------------------------------------
    def _cached(self, key: str) -> Path | None:
        for p in self.media_dir.glob(f"{key}.*"):
            if p.is_file() and not p.name.startswith("."):
                return p
        return None

    def _fetch(self, key: str, url: str | None) -> Path:
        """The cached copy of url, downloading it once (in the background if slow)."""
        hit = self._cached(key)
        if hit:
            os.utime(hit)  # most recently used, for the cache budget
            return hit
        if not url:
            raise PetihtError("NOT_FOUND", "There is no file for this item.")
        with self._lock:
            failed = self._failed.get(key)
            if failed and time.time() - failed[0] < FAIL_MEMORY:
                raise failed[1]
            ev = self._running.get(key)
            if ev is None:
                ev = threading.Event()
                self._running[key] = ev
                threading.Thread(target=self._download, args=(key, url, ev), name=f"media-{key}", daemon=True).start()
        if not ev.wait(self.wait):
            raise MediaPreparing(key)
        with self._lock:
            failed = self._failed.get(key)
        if failed and time.time() - failed[0] < FAIL_MEMORY:
            raise failed[1]
        hit = self._cached(key)
        if not hit:
            raise PetihtError("PETIHT_ERROR", "The file could not be downloaded.")
        return hit

    def _download(self, key: str, url: str, ev: threading.Event) -> None:
        try:
            self._client().download(url, self.media_dir, key, max_bytes=self.max_media)
            with self._lock:
                self._failed.pop(key, None)
            self._prune()
        except PetihtError as e:
            with self._lock:
                self._failed[key] = (time.time(), e)
        except Exception:  # noqa: BLE001
            log.exception("media download %s failed", key)
            with self._lock:
                self._failed[key] = (time.time(), PetihtError("PETIHT_ERROR", "The file could not be downloaded."))
        finally:
            with self._lock:
                self._running.pop(key, None)
            ev.set()

    def _prune(self) -> None:
        files = [p for p in self.media_dir.iterdir() if p.is_file() and not p.name.startswith(".")]
        total = sum(p.stat().st_size for p in files)
        if total <= self.budget:
            return
        for p in sorted(files, key=lambda p: p.stat().st_mtime):
            if total <= self.budget:
                break
            size = p.stat().st_size
            try:
                p.unlink()
                total -= size
            except OSError:
                pass

    def forget(self, mid: str) -> None:
        """Drop the cached copies and the preview of an id (after "Delete local copy")."""
        for d in (self.media_dir, self.thumb_dir):
            for p in d.glob(f"{mid}.*"):
                p.unlink(missing_ok=True)
            for p in d.glob(f"{mid}-poster.*"):
                p.unlink(missing_ok=True)

    # -- routes -----------------------------------------------------------------
    def full(self, mid: str) -> Path:
        it = self._item(mid)
        if it["local"]:
            return it["local"]
        return self._fetch(mid, it["url"])

    def thumb(self, mid: str) -> Path:
        it = self._item(mid)
        out = self.thumb_dir / f"{mid}.jpg"
        if it["kind"] == "photo":
            src = it["local"] or self._fetch(mid, it["url"])
            return self._photo_thumb(src, out)
        # A video: Petiht's own picture first, then a frame from the file.
        if it["poster"]:
            try:
                src = self._fetch(f"{mid}-poster", it["poster"])
                if sniff_media(src.read_bytes()[:32]) not in VIDEO_EXT:
                    return self._photo_thumb(src, out)
            except PetihtError:
                pass
        src = it["local"] or self._cached(mid)
        if src and ffmpeg_path():
            return self._video_poster(src, out)
        raise PetihtError("NO_POSTER", "No picture for this video yet.")

    # -- by Petiht URL (Telenovela cast photos, episode videos) ------------------
    def by_url(self, url: Any, which: str) -> Path:
        """A Petiht media URL the page got from Petiht (cast photo, episode video), cached.

        The page never loads Petiht URLs itself (security.md 4); it asks here, and the
        URL must pass the same host rule as every download (https on petiht.com, a
        subdomain, the configured base host, or a host Petiht returned for this user).
        """
        url = url if isinstance(url, str) else ""
        if not url or len(url) > 800 or not self._client().media_allowed(url):
            raise PetihtError("NOT_FOUND", "That picture is not from Petiht.")
        key = "u-" + hashlib.sha1(url.encode("utf-8")).hexdigest()[:16]
        src = self._fetch(key, url)
        if which == "full":
            return src
        out = self.thumb_dir / f"{key}.jpg"
        kind = sniff_media(src.read_bytes()[:32])
        if kind in VIDEO_EXT:
            if ffmpeg_path():
                return self._video_poster(src, out)
            raise PetihtError("NO_POSTER", "No picture for this video yet.")
        return self._photo_thumb(src, out)

    # -- images -----------------------------------------------------------------
    def _fresh(self, out: Path, src: Path) -> bool:
        return out.is_file() and out.stat().st_mtime >= src.stat().st_mtime and out.stat().st_size > 0

    def _photo_thumb(self, src: Path, out: Path) -> Path:
        if Image is None:
            return src  # no Pillow: the original photo does the job, only bigger
        if self._fresh(out, src):
            return out
        tmp = out.with_name(f".{out.name}.{os.getpid()}.{threading.get_ident()}.tmp")
        try:
            with Image.open(src) as im:
                im = ImageOps.exif_transpose(im)
                im.thumbnail((THUMB_PX, THUMB_PX), Image.Resampling.LANCZOS)
                if im.mode in ("RGBA", "LA", "P"):
                    im = im.convert("RGBA")
                    bg = Image.new("RGB", im.size, CARD_BG)
                    bg.paste(im, mask=im.getchannel("A"))
                    im = bg
                elif im.mode != "RGB":
                    im = im.convert("RGB")
                im.save(tmp, "JPEG", quality=80, optimize=True, progressive=True)
            os.replace(tmp, out)
            return out
        except Exception:  # noqa: BLE001  (a broken or huge image: show the original)
            log.warning("thumbnail failed for %s", src.name)
            tmp.unlink(missing_ok=True)
            return src

    def _video_poster(self, src: Path, out: Path) -> Path:
        if self._fresh(out, src):
            return out
        exe = ffmpeg_path()
        if not exe:
            raise PetihtError("NO_POSTER", "No picture for this video yet.")
        tmp = out.with_name(f".{out.stem}.{os.getpid()}.{threading.get_ident()}.tmp.jpg")
        cmd = [exe, "-nostdin", "-hide_banner", "-loglevel", "error", "-y", "-ss", "0.5", "-i", str(src),
               "-frames:v", "1", "-vf", f"scale='min({THUMB_PX},iw)':-2", "-q:v", "4", str(tmp)]
        try:
            subprocess.run(cmd, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=20, check=True)  # noqa: S603
            if not tmp.is_file() or tmp.stat().st_size == 0:
                # Shorter than 0.5 s: take the first frame.
                cmd[cmd.index("-ss") + 1] = "0"
                subprocess.run(cmd, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=20, check=True)  # noqa: S603
            if not tmp.is_file() or tmp.stat().st_size == 0:
                raise OSError("no frame")
            os.replace(tmp, out)
            return out
        except (OSError, subprocess.SubprocessError):
            tmp.unlink(missing_ok=True)
            raise PetihtError("NO_POSTER", "No picture for this video yet.") from None
