"""The gallery: local copies in data/creations/ plus the user's Petiht gallery (R10).

Local items: one meta file per creation (data/creations/meta/<id>.json) next to the
media file (data/creations/<id>.<ext>). Remote items come from
``ai/petiht-pro/gallery`` (videos) and ``ai/skills/gallery`` (skill pictures), cached
for 60 s, and are de-duplicated against local items by their Petiht URL.
"""
from __future__ import annotations

import os
import re
import subprocess
import sys
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable

from .petiht import PetihtClient, PetihtError
from .store import ID_RE, DataStore, new_id

KINDS = ("photo", "video", "episode")
FILTERS = {"all": KINDS, "photos": ("photo",), "videos": ("video",), "episodes": ("episode",)}
REMOTE_TTL = 60.0
REMOTE_ID = re.compile(r"^(pp|sk)-(\d{1,12})(?:-(\d{1,2}))?$")


def now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _norm_time(s: Any) -> str:
    """Petiht's 'YYYY-MM-DD HH:MM:SS' and our ISO strings, as one sortable form."""
    s = str(s or "")
    return s.replace(" ", "T").rstrip("Z")[:19]


class Creations:
    def __init__(self, store: DataStore, client: Callable[[], PetihtClient]) -> None:
        self.store = store
        self._client = client
        self._remote: tuple[float, list[dict[str, Any]], str | None] = (0.0, [], None)
        self._lock = threading.Lock()
        self.on_delete_local: Callable[[str], None] = lambda cid: None

    # -- local ----------------------------------------------------------------
    def _meta_path(self, cid: str) -> Path:
        if not ID_RE.match(cid or ""):
            raise PetihtError("NOT_FOUND", "That creation is not here.")
        return self.store.meta_dir / f"{cid}.json"

    def add(self, *, kind: str, tool: str, title: str, prompt: str, file: Path | None, remote_url: str | None,
            job_id: str | None = None, source: str = "studio", cid: str | None = None) -> dict[str, Any]:
        assert kind in KINDS
        cid = cid or new_id("cr")
        meta = {
            "id": cid, "kind": kind, "tool": tool, "title": (title or "")[:120], "prompt": (prompt or "")[:600],
            "createdAt": now_iso(), "remoteUrl": remote_url, "file": file.name if file else None, "jobId": job_id,
            "source": source,
        }
        self.store.write_json(self._meta_path(cid), meta)
        return self._public(meta)

    def reserve_id(self) -> str:
        return new_id("cr")

    def _local(self) -> list[dict[str, Any]]:
        out = []
        for p in self.store.meta_dir.glob("cr-*.json"):
            m = self.store.read_json(p, None)
            if isinstance(m, dict) and m.get("id") == p.stem:
                out.append(m)
        return out

    def _public(self, m: dict[str, Any]) -> dict[str, Any]:
        f = self._file(m)
        return {
            "id": m["id"], "kind": m["kind"], "tool": m.get("tool"), "title": m.get("title", ""),
            "prompt": m.get("prompt", ""), "createdAt": m.get("createdAt"), "remoteUrl": m.get("remoteUrl"),
            "hasLocal": f is not None, "size": f.stat().st_size if f else None,
            "mediaType": (f.suffix.lstrip(".") if f else None), "source": m.get("source", "studio"), "origin": "local",
        }

    def _file(self, m: dict[str, Any]) -> Path | None:
        name = m.get("file")
        if not name:
            return None
        p = self.store.creations_dir / name
        try:
            p = self.store.contained(p, self.store.creations_dir)
        except PetihtError:
            return None
        return p if p.is_file() else None

    def get(self, cid: str) -> dict[str, Any]:
        m = self.store.read_json(self._meta_path(cid), None)
        if not m:
            raise PetihtError("NOT_FOUND", "That creation is not here.")
        return m

    def file_path(self, cid: str) -> Path:
        f = self._file(self.get(cid))
        if not f:
            raise PetihtError("NOT_FOUND", "There is no local copy of this creation.")
        return f

    def delete_local(self, cid: str) -> dict[str, Any]:
        m = self.get(cid)
        f = self._file(m)
        if f:
            f.unlink()
        self.on_delete_local(cid)  # its preview goes too (R14.7)
        if m.get("remoteUrl"):
            m["file"] = None
            self.store.write_json(self._meta_path(cid), m)
            return {**self._public(m), "deleted": True}
        self._meta_path(cid).unlink(missing_ok=True)
        return {"id": cid, "deleted": True, "hasLocal": False}

    # -- remote ---------------------------------------------------------------
    def remote(self, force: bool = False) -> tuple[list[dict[str, Any]], str | None]:
        with self._lock:
            at, items, err = self._remote
            if not force and time.time() - at < REMOTE_TTL:
                return items, err
        items, err = [], None
        try:
            c = self._client()
            pp = (c.post("ai/petiht-pro/gallery", {"page": 1, "limit": 40}).get("data") or {}).get("items") or []
            for it in pp:
                url = it.get("output_url") or it.get("output_video_url")
                if not url or not str(it.get("id", "")).isdigit():
                    continue
                # image_url is the photo the video started from (petiht_pro.php gallery): its poster.
                poster = it.get("image_url") if isinstance(it.get("image_url"), str) and str(it.get("image_url")).startswith("http") else None
                items.append({
                    "id": f"pp-{it['id']}", "kind": "video", "tool": "video", "title": "Petiht video",
                    "prompt": str(it.get("prompt") or "")[:300], "createdAt": _norm_time(it.get("created_at")),
                    "remoteUrl": url, "posterUrl": poster, "hasLocal": False, "size": None, "mediaType": None,
                    "source": "petiht", "origin": "petiht",
                })
            sk = (c.get("ai/skills/gallery").get("data") or {}).get("runs") or []
            for run in sk:
                for i, o in enumerate(run.get("outputs") or []):
                    if not o.get("url") or not str(run.get("run_id", "")).isdigit():
                        continue
                    items.append({
                        "id": f"sk-{run['run_id']}-{i}", "kind": "photo", "tool": "skill",
                        "title": str(run.get("title") or "Petiht skill")[:120], "prompt": "",
                        "createdAt": _norm_time(run.get("created_at")), "remoteUrl": o["url"], "hasLocal": False,
                        "size": None, "mediaType": None, "source": "petiht", "origin": "petiht",
                    })
        except PetihtError as e:
            err = e.code
        with self._lock:
            self._remote = (time.time(), items, err)
        return items, err

    def invalidate_remote(self) -> None:
        with self._lock:
            self._remote = (0.0, [], None)

    def list(self, filt: str = "all", *, include_remote: bool = True) -> dict[str, Any]:
        kinds = FILTERS.get(filt)
        if kinds is None:
            raise PetihtError("BAD_REQUEST", "Filter must be all, photos, videos or episodes.")
        local = [self._public(m) for m in self._local()]
        seen = {i["remoteUrl"] for i in local if i["remoteUrl"]}
        remote_err = None
        remote: list[dict[str, Any]] = []
        if include_remote:
            r, remote_err = self.remote()
            remote = [i for i in r if i["remoteUrl"] not in seen]
        items = [i for i in local + remote if i["kind"] in kinds]
        items.sort(key=lambda i: _norm_time(i["createdAt"]), reverse=True)
        return {"items": items, "remoteError": remote_err}

    def download(self, cid: str) -> dict[str, Any]:
        """Keep a local copy: a remote Petiht item, or a local item whose file was deleted."""
        m = REMOTE_ID.match(cid or "")
        if m:
            items, _ = self.remote()
            it = next((i for i in items if i["id"] == cid), None)
            if not it:
                items, _ = self.remote(force=True)
                it = next((i for i in items if i["id"] == cid), None)
            if not it:
                raise PetihtError("NOT_FOUND", "That item is no longer in your Petiht gallery.")
            for local in self._local():
                if local.get("remoteUrl") == it["remoteUrl"] and self._file(local):
                    return self._public(local)
            new = self.reserve_id()
            path, _ = self._client().download(it["remoteUrl"], self.store.creations_dir, new)
            item = self.add(kind=it["kind"], tool=it["tool"], title=it["title"], prompt=it["prompt"], file=path,
                            remote_url=it["remoteUrl"], source="petiht", cid=new)
            if it.get("posterUrl"):
                meta = self.get(new)
                meta["posterUrl"] = it["posterUrl"]
                self.store.write_json(self._meta_path(new), meta)
            return item
        meta = self.get(cid)
        if self._file(meta):
            return self._public(meta)
        if not meta.get("remoteUrl"):
            raise PetihtError("NOT_FOUND", "There is nothing to download for this item.")
        path, _ = self._client().download(meta["remoteUrl"], self.store.creations_dir, cid)
        meta["file"] = path.name
        self.store.write_json(self._meta_path(cid), meta)
        return self._public(meta)

    def open_folder(self, cid: str | None = None) -> bool:
        target = self.store.creations_dir
        select = None
        if cid:
            try:
                select = self.file_path(cid)
            except PetihtError:
                select = None
        if os.environ.get("PETIHT_STUDIO_NO_OPEN"):
            return True
        try:
            if sys.platform.startswith("win"):
                if select:
                    subprocess.Popen(["explorer", "/select,", str(select)])  # noqa: S603,S607
                else:
                    os.startfile(str(target))  # type: ignore[attr-defined]  # noqa: S606
            elif sys.platform == "darwin":
                subprocess.Popen(["open", "-R", str(select)] if select else ["open", str(target)])  # noqa: S603,S607
            else:
                subprocess.Popen(["xdg-open", str(target)])  # noqa: S603,S607
            return True
        except OSError:
            return False
