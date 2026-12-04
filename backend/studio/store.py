"""The app's data folder.

    settings.json                 base URL, language, media hosts        (not secret)
    credentials/petiht.json       API key, API secret, token, username   (masked by credentialMasks "credentials/")
    brandkit.json, brandkit/      local brand kit
    inbox/                        photos the page sent, before upload to Petiht
    jobs/<id>.json                one file per job
    creations/<id>.<ext>          downloaded media
    creations/meta/<id>.json      one file per creation

Writes are atomic: a temp file in the same folder, then ``os.replace``. The
credentials temp file therefore stays inside the masked folder too.
"""
from __future__ import annotations

import contextlib
import json
import os
import re
import threading
import time
import uuid
from pathlib import Path
from typing import Any

from .petiht import DEFAULT_BASE_URL, PetihtError, sniff_image

ID_RE = re.compile(r"^[a-z0-9][a-z0-9_-]{5,63}$")
MAX_PHOTO = 10 * 1024 * 1024  # Petiht's own limit for ai/goat/upload
LANGS = ("en", "ht", "fr")

_lock = threading.RLock()


def new_id(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:16]}"


class DataStore:
    def __init__(self, root: Path) -> None:
        self.root = Path(root).resolve()
        self.root.mkdir(parents=True, exist_ok=True)
        self.credentials_dir = self.root / "credentials"
        self.inbox_dir = self.root / "inbox"
        self.jobs_dir = self.root / "jobs"
        self.creations_dir = self.root / "creations"
        self.meta_dir = self.creations_dir / "meta"
        self.brand_dir = self.root / "brandkit"
        for d in (self.credentials_dir, self.inbox_dir, self.jobs_dir, self.creations_dir, self.meta_dir, self.brand_dir):
            d.mkdir(parents=True, exist_ok=True)
        try:
            os.chmod(self.credentials_dir, 0o700)
        except OSError:
            pass

    # -- generic JSON -------------------------------------------------------
    def read_json(self, path: Path, default: Any) -> Any:
        # Windows: opening a file while another thread replaces it raises PermissionError
        # for a moment; that is not "missing", so try again briefly.
        for attempt in range(50):
            try:
                return json.loads(path.read_text(encoding="utf-8"))
            except FileNotFoundError:
                return default
            except PermissionError:
                if attempt == 49:
                    return default
                time.sleep(0.01)
            except (OSError, ValueError):
                return default
        return default

    def write_json(self, path: Path, data: Any, *, private: bool = False) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.parent / f".{path.name}.{uuid.uuid4().hex}.tmp"
        with _lock:
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(data, f, ensure_ascii=False, indent=1)
            if private:
                try:
                    os.chmod(tmp, 0o600)
                except OSError:
                    pass
            # Windows refuses to replace a file another thread or process has open for
            # reading (the page polls job files), with PermissionError. Readers hold it for
            # microseconds, so try again for up to ~1 s. Local file only, nothing remote.
            for attempt in range(50):
                try:
                    os.replace(tmp, path)
                    break
                except PermissionError:
                    if attempt == 49:
                        tmp.unlink(missing_ok=True)
                        raise
                    time.sleep(0.02)

    @contextlib.contextmanager
    def lock(self, path: Path, *, wait: float = 10.0, stale: float = 120.0):
        """A lock shared by the backend and the MCP server (two processes): an O_EXCL lock file.
        A lock file older than `stale` seconds is from a process that died and is taken over."""
        lock = path.with_name(path.name + ".lock")
        lock.parent.mkdir(parents=True, exist_ok=True)
        end = time.time() + wait
        while True:
            try:
                fd = os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
                os.write(fd, str(os.getpid()).encode())
                os.close(fd)
                break
            except FileExistsError:
                try:
                    if time.time() - lock.stat().st_mtime > stale:
                        lock.unlink(missing_ok=True)
                        continue
                except FileNotFoundError:
                    continue
                if time.time() > end:
                    raise PetihtError("BUSY", "Petiht Studio is busy with this right now. Try again in a moment.") from None
                time.sleep(0.05)
        try:
            yield
        finally:
            lock.unlink(missing_ok=True)

    def contained(self, path: Path, base: Path) -> Path:
        p = Path(path).resolve()
        if not p.is_relative_to(base.resolve()):
            raise PetihtError("NOT_FOUND", "not found")
        return p

    # -- settings ------------------------------------------------------------
    @property
    def settings_path(self) -> Path:
        return self.root / "settings.json"

    def settings(self) -> dict[str, Any]:
        s = self.read_json(self.settings_path, {})
        if not isinstance(s, dict):
            s = {}
        lang = s.get("language")
        hosts = s.get("mediaHosts")
        return {
            "baseUrl": s.get("baseUrl") if isinstance(s.get("baseUrl"), str) else DEFAULT_BASE_URL,
            "language": lang if lang in LANGS else "en",
            "mediaHosts": [h for h in hosts if isinstance(h, str)][:20] if isinstance(hosts, list) else [],
            # Settings → Appearance (spec halloween-theme HW12): off unless the user turned it on.
            "halloween": s.get("halloween") is True,
        }

    def update_settings(self, **changes: Any) -> dict[str, Any]:
        with _lock:
            s = self.settings()
            s.update({k: v for k, v in changes.items() if v is not None})
            self.write_json(self.settings_path, s)
            return s

    def remember_media_host(self, host: str) -> None:
        host = (host or "").lower()
        if not host or len(host) > 253:
            return
        with _lock:
            s = self.settings()
            if host not in s["mediaHosts"]:
                self.update_settings(mediaHosts=(s["mediaHosts"] + [host])[-20:])

    # -- credentials (never leave the backend) ------------------------------
    @property
    def credentials_path(self) -> Path:
        return self.credentials_dir / "petiht.json"

    def credentials(self) -> dict[str, Any]:
        c = self.read_json(self.credentials_path, {})
        return c if isinstance(c, dict) else {}

    def update_credentials(self, **changes: Any) -> None:
        # pending*: a new account waiting for its activation code (security rule 17).
        allowed = {"apiKey", "apiSecret", "token", "username", "userId", "pendingToken", "pendingUser", "pendingUserId"}
        assert set(changes) <= allowed, set(changes) - allowed
        with _lock:
            c = self.credentials()
            for k, v in changes.items():
                if v is None:
                    c.pop(k, None)
                else:
                    c[k] = v
            self.write_json(self.credentials_path, c, private=True)

    # -- inbox ----------------------------------------------------------------
    def save_photo(self, name: str, data: bytes) -> dict[str, Any]:
        if not data:
            raise PetihtError("BAD_IMAGE", "The photo is empty.")
        if len(data) > MAX_PHOTO:
            raise PetihtError("BAD_IMAGE", "The photo is larger than 10 MB, Petiht's limit.")
        kind = sniff_image(data[:16])
        if not kind:
            raise PetihtError("BAD_IMAGE", "This file is not a JPG, PNG, GIF or WebP photo.")
        pid = new_id("ph")
        (self.inbox_dir / f"{pid}.{kind}").write_bytes(data)
        safe = re.sub(r"[^\w.\- ]", "_", (name or "photo")).strip()[:80] or "photo"
        meta = {"photoId": pid, "name": safe, "size": len(data), "type": kind}
        self.write_json(self.inbox_dir / f"{pid}.json", meta)
        return meta

    def photo(self, photo_id: str) -> tuple[dict[str, Any], bytes]:
        if not isinstance(photo_id, str) or not ID_RE.match(photo_id):
            raise PetihtError("NOT_FOUND", "That photo is no longer here. Add it again.")
        meta = self.read_json(self.inbox_dir / f"{photo_id}.json", None)
        if not meta:
            raise PetihtError("NOT_FOUND", "That photo is no longer here. Add it again.")
        return meta, (self.inbox_dir / f"{photo_id}.{meta['type']}").read_bytes()
