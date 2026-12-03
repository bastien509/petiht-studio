"""Family Archive (family-archive FA1-FA4; rules 5 and 9).

An archive is one folder of old photos. Its price is the number of photos times Petiht's
price for one restoration, shown as one total and confirmed once. The backend then
restores the photos one after the other, each as a normal `restore` job (its own price
check, never retried by itself), and keeps going when one fails. The state is on disk, so
a restart goes on where it stopped without a second paid call for any photo.
"""
from __future__ import annotations

import logging
import re
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from . import pricing
from .creations import now_iso
from .jobs import JobManager
from .petiht import PetihtError
from .store import ID_RE, DataStore, new_id

log = logging.getLogger("petiht-studio.archive")

MAX_PHOTOS = 100
GROUPS = ("folder", "date")
# Petiht or the account cannot go on: stop the batch, the photos left are not charged.
STOP_CODES = ("NOT_SIGNED_IN", "NOT_CONFIGURED", "NOT_ENOUGH_CREDITS", "PETIHT_UNREACHABLE", "PETIHT_TIMEOUT", "VERIFIED_ONLY")
LEFT = ("waiting",)
MEMORY_PROMPT = ("A warm family memory: the people in these restored old photos come gently to life, smile and look at "
                 "each other. Soft light, slow camera moves, no text on screen.")


def _text(v: Any, n: int) -> str:
    return re.sub(r"\s+", " ", v if isinstance(v, str) else "").strip()[:n]


def _album_folder(rel: str, archive_name: str) -> str:
    parts = [p for p in re.split(r"[\\/]+", rel or "") if p and p not in (".", "..")]
    # The first part is the dropped folder itself; the album is the subfolder path under it.
    folders = parts[1:-1] if len(parts) > 2 else []
    return " / ".join(folders) if folders else archive_name


def _exif_year(path: Path) -> int | None:
    try:
        from PIL import Image  # optional (bundled with Kiro Crew's Python)
    except ImportError:
        return None
    try:
        with Image.open(path) as im:
            exif = im.getexif()
            raw = exif.get_ifd(0x8769).get(36867) or exif.get(36867) or exif.get(306)
    except Exception:  # noqa: BLE001 - a photo without readable EXIF
        return None
    m = re.match(r"^(\d{4}):\d{2}:\d{2}", str(raw or ""))
    year = int(m.group(1)) if m else None
    return year if year and 1826 <= year <= datetime.now().year else None


class Archives:
    def __init__(self, store: DataStore, client, jobs: JobManager, creations) -> None:
        self.store = store
        self._client = client
        self.jobs = jobs
        self.creations = creations
        self.dir = store.root / "archives"
        self.dir.mkdir(parents=True, exist_ok=True)
        self._drivers: set[str] = set()
        self._guard = threading.Lock()
        self.wait = max(0.01, 1.0 * jobs.poll_scale)

    # -- storage ----------------------------------------------------------------
    def _path(self, aid: Any):
        if not isinstance(aid, str) or not ID_RE.match(aid) or not aid.startswith("ar-"):
            raise PetihtError("NOT_FOUND", "That archive is not here.")
        return self.dir / f"{aid}.json"

    def _read(self, aid: str) -> dict[str, Any]:
        a = self.store.read_json(self._path(aid), None)
        if not isinstance(a, dict):
            raise PetihtError("NOT_FOUND", "That archive is not here.")
        return a

    def _write(self, a: dict[str, Any]) -> None:
        a["updatedAt"] = now_iso()
        self.store.write_json(self._path(a["id"]), a)

    def _ids(self) -> list[str]:
        return sorted(p.stem for p in self.dir.glob("ar-*.json") if ID_RE.match(p.stem))

    # -- create -----------------------------------------------------------------
    def create(self, body: Any) -> dict[str, Any]:
        if not isinstance(body, dict):
            raise PetihtError("BAD_REQUEST", "Send the archive as an object.")
        name = _text(body.get("name"), 80) or "Family photos"
        group = body.get("groupBy", "folder")
        if group not in GROUPS:
            raise PetihtError("BAD_REQUEST", "Group the albums by folder or by date.")
        raw = body.get("items")
        if not isinstance(raw, list) or not 1 <= len(raw) <= MAX_PHOTOS:
            raise PetihtError("BAD_REQUEST", f"An archive has 1 to {MAX_PHOTOS} photos.")
        items = []
        for n, it in enumerate(raw):
            if not isinstance(it, dict):
                raise PetihtError("BAD_REQUEST", "Each photo must be an object.")
            meta, _ = self.store.photo(it.get("photoId"))  # the photo was added with /api/photos (magic bytes, 10 MB)
            if meta["type"] == "gif":
                raise PetihtError("BAD_IMAGE", f"{meta['name']}: Petiht restores JPG, PNG and WebP photos.")
            rel = _text(it.get("relPath"), 400)
            year = _exif_year(self.store.inbox_dir / f"{meta['photoId']}.{meta['type']}")
            lm = it.get("lastModified")
            if year is None and isinstance(lm, (int, float)) and not isinstance(lm, bool) and lm > 0:
                year = datetime.fromtimestamp(lm / 1000, timezone.utc).year
            aspect = it.get("aspect") if it.get("aspect") in ("3:4", "4:3") else "3:4"
            items.append({"n": n, "photoId": meta["photoId"], "name": meta["name"], "relPath": rel,
                          "folder": _album_folder(rel, name), "year": year, "aspect": aspect,
                          "state": "waiting", "jobId": None, "creationId": None, "error": None, "attempts": 0})
        a = {"id": new_id("ar"), "name": name, "groupBy": group, "prompt": _text(body.get("prompt"), 300), "createdAt": now_iso(),
             "status": "new", "unit": None, "confirmedTotal": None, "reason": None, "items": items, "memory": None, "share": None}
        self._write(a)
        return self.public(a)

    # -- reading ----------------------------------------------------------------
    def public(self, a: dict[str, Any]) -> dict[str, Any]:
        out = {k: v for k, v in a.items() if k != "items"}
        out["items"] = [self._item_public(a, i) for i in a["items"]]
        counts = {s: sum(1 for i in a["items"] if i["state"] == s) for s in ("waiting", "working", "done", "failed", "unknown")}
        out["counts"] = counts | {"total": len(a["items"])}
        albums: dict[str, list[int]] = {}
        for i in a["items"]:
            key = i["folder"] if a["groupBy"] == "folder" else (str(i["year"]) if i["year"] else "")
            albums.setdefault(key, []).append(i["n"])
        order = sorted(albums) if a["groupBy"] == "date" else list(albums)
        out["albums"] = [{"name": k, "items": albums[k]} for k in order]
        return out

    @staticmethod
    def _item_public(a: dict[str, Any], i: dict[str, Any]) -> dict[str, Any]:
        return {k: i.get(k) for k in ("n", "name", "relPath", "folder", "year", "aspect", "state", "creationId", "error")}

    def list(self) -> list[dict[str, Any]]:
        out = []
        for aid in self._ids():
            try:
                a = self._read(aid)
            except PetihtError:
                continue
            p = self.public(a)
            out.append({k: p[k] for k in ("id", "name", "status", "createdAt", "counts", "groupBy")})
        out.sort(key=lambda x: x.get("createdAt", ""), reverse=True)
        return out

    def get(self, aid: str) -> dict[str, Any]:
        a = self._read(aid)
        if a["status"] in ("running", "stopping"):
            self._kick(aid)  # a driver lost with a process is started again (FA2.5)
        return self.public(a)

    def group(self, aid: str, group: Any) -> dict[str, Any]:
        if group not in GROUPS:
            raise PetihtError("BAD_REQUEST", "Group the albums by folder or by date.")
        with self.store.lock(self._path(aid)):
            a = self._read(aid)
            a["groupBy"] = group
            self._write(a)
            return self.public(a)

    def before_path(self, aid: str, n: Any) -> Path:
        a = self._read(aid)
        it = next((i for i in a["items"] if str(i["n"]) == str(n)), None)
        if not it:
            raise PetihtError("NOT_FOUND", "That photo is not in the archive.")
        meta, _ = self.store.photo(it["photoId"])
        return self.store.contained(self.store.inbox_dir / f"{meta['photoId']}.{meta['type']}", self.store.inbox_dir)

    # -- prices -----------------------------------------------------------------
    def _unit(self) -> float:
        return pricing.quote(self._client(), "restore", {})["credits"]

    def _total(self, count: int, unit: float) -> dict[str, Any]:
        return {"count": count, "unit": unit, "total": round(count * unit, 2), "label": f"{count} × Petiht's price for one restoration"}

    def quote(self, aid: str) -> dict[str, Any]:
        a = self._read(aid)
        return self._total(sum(1 for i in a["items"] if i["state"] in LEFT), self._unit())

    def retry_quote(self, aid: str) -> dict[str, Any]:
        a = self._read(aid)
        return self._total(sum(1 for i in a["items"] if i["state"] == "failed"), self._unit())

    def _confirm(self, q: dict[str, Any], confirm_total: Any) -> None:
        if q["count"] == 0:
            raise PetihtError("BAD_REQUEST", "There is no photo to restore here.")
        try:
            confirmed = float(confirm_total) if confirm_total is not None and not isinstance(confirm_total, bool) else None
        except (TypeError, ValueError):
            confirmed = None
        if confirmed is None:
            raise PetihtError("CONFIRM_TOTAL_REQUIRED",
                              f"Restoring {q['count']} photos costs {q['total']:g} credits ({q['label']}). Confirm this total to start.",
                              extra={"total": q["total"], "count": q["count"], "unit": q["unit"]})
        if not pricing.same_price(q["total"], confirmed):
            raise PetihtError("PRICE_CHANGED", f"Petiht's price now makes {q['total']:g} credits (you confirmed {confirmed:g}). Nothing was started.",
                              extra={"total": q["total"], "count": q["count"], "unit": q["unit"], "confirmed": confirmed})

    # -- start / stop / retry -------------------------------------------------------
    def start(self, aid: str, confirm_total: Any) -> dict[str, Any]:
        with self.store.lock(self._path(aid)):
            a = self._read(aid)
            if a["status"] in ("running", "stopping"):
                raise PetihtError("BAD_REQUEST", "This archive is being restored.")
            q = self._total(sum(1 for i in a["items"] if i["state"] in LEFT), self._unit())
            self._confirm(q, confirm_total)
            a.update(status="running", unit=q["unit"], confirmedTotal=q["total"], reason=None)
            self._write(a)
        self._kick(aid)
        return self.public(self._read(aid))

    def retry(self, aid: str, confirm_total: Any) -> dict[str, Any]:
        """FA2.7: the failed photos again, for their own confirmed total. "Check your gallery" ones are left alone."""
        with self.store.lock(self._path(aid)):
            a = self._read(aid)
            if a["status"] in ("running", "stopping"):
                raise PetihtError("BAD_REQUEST", "This archive is being restored.")
            if any(i["state"] == "waiting" for i in a["items"]):
                raise PetihtError("BAD_REQUEST", "Continue the photos not started yet first.")
            q = self._total(sum(1 for i in a["items"] if i["state"] == "failed"), self._unit())
            self._confirm(q, confirm_total)
            for i in a["items"]:
                if i["state"] == "failed":
                    i.update(state="waiting", error=None, jobId=None)
            a.update(status="running", unit=q["unit"], confirmedTotal=q["total"], reason=None)
            self._write(a)
        self._kick(aid)
        return self.public(self._read(aid))

    def stop(self, aid: str) -> dict[str, Any]:
        with self.store.lock(self._path(aid)):
            a = self._read(aid)
            if a["status"] == "running":
                working = any(i["state"] == "working" for i in a["items"])
                a["status"] = "stopping" if working else "stopped"
                a["reason"] = {"code": "STOPPED", "message": "You stopped the batch. The photos left were not charged."}
                self._write(a)
            return self.public(a)

    def delete(self, aid: str) -> dict[str, Any]:
        with self.store.lock(self._path(aid)):
            a = self._read(aid)
            if a["status"] in ("running", "stopping"):
                raise PetihtError("BAD_REQUEST", "Stop the batch first.")
            self._path(aid).unlink(missing_ok=True)
        return {"id": aid, "deleted": True}

    # -- the driver -------------------------------------------------------------------
    def resume_all(self) -> None:
        """At start-up, after jobs.resume_all(): go on with every archive that was running."""
        for aid in self._ids():
            try:
                if self._read(aid)["status"] in ("running", "stopping"):
                    self._kick(aid)
            except PetihtError:
                continue

    def _kick(self, aid: str) -> None:
        with self._guard:
            if aid in self._drivers:
                return
            self._drivers.add(aid)
        threading.Thread(target=self._drive, args=(aid,), name=f"petiht-archive-{aid}", daemon=True).start()

    def _drive(self, aid: str) -> None:
        try:
            while self._step(aid):
                pass
        except Exception:  # noqa: BLE001
            log.exception("archive %s: the batch stopped", aid)
            try:
                with self.store.lock(self._path(aid)):
                    a = self._read(aid)
                    a.update(status="stopped", reason={"code": "INTERNAL", "message": "Petiht Studio had a problem. The photos left were not charged."})
                    self._write(a)
            except PetihtError:
                pass
        finally:
            with self._guard:
                self._drivers.discard(aid)

    def _wait_job(self, jid: str) -> dict[str, Any]:
        while True:
            job = self.jobs.get(jid, resume=True)
            if not job["active"]:
                return job
            time.sleep(self.wait)

    def _step(self, aid: str) -> bool:
        """One photo. False when the batch has nothing more to do now."""
        a = self._read(aid)
        working = next((i for i in a["items"] if i["state"] == "working"), None)
        if working:
            job = self._wait_job(working["jobId"])
            with self.store.lock(self._path(aid)):
                a = self._read(aid)
                it = next(i for i in a["items"] if i["n"] == working["n"])
                self._finish(a, it, job)
                self._write(a)
            return True
        if a["status"] != "running":
            if a["status"] == "stopping":
                with self.store.lock(self._path(aid)):
                    a = self._read(aid)
                    a["status"] = "stopped"
                    self._write(a)
            return False
        nxt = next((i for i in a["items"] if i["state"] == "waiting"), None)
        with self.store.lock(self._path(aid)):
            a = self._read(aid)
            if nxt is None:
                bad = any(i["state"] in ("failed", "unknown") for i in a["items"])
                a["status"] = "partly-done" if bad else "done"
                self._write(a)
                return False
            it = next(i for i in a["items"] if i["n"] == nxt["n"])
            spec = {"photoId": it["photoId"], "prompt": a.get("prompt") or "", "aspect": it["aspect"], "archiveId": a["id"]}
            try:
                job = self.jobs.start("restore", spec, a["unit"])
            except PetihtError as e:
                self._refused(a, it, e)
                self._write(a)
                return a["status"] == "running"
            it.update(state="working", jobId=job["id"], attempts=it.get("attempts", 0) + 1)
            self._write(a)
        return True

    def _refused(self, a: dict[str, Any], it: dict[str, Any], e: PetihtError) -> None:
        """Petiht or the account said no before anything was charged."""
        if e.code == "PRICE_CHANGED":
            a.update(status="price-changed", reason={"code": "PRICE_CHANGED", "message": e.message, "extra": {"unit": e.extra.get("price")}})
        elif e.code in STOP_CODES:
            a.update(status="stopped", reason=e.to_dict())
        else:
            it.update(state="failed", error=e.to_dict())

    def _finish(self, a: dict[str, Any], it: dict[str, Any], job: dict[str, Any]) -> None:
        if job["state"] == "done" and job.get("creationIds"):
            it.update(state="done", creationId=job["creationIds"][0], error=None)
            return
        err = job.get("error") or {"code": "ERROR", "message": "Not restored."}
        if job["state"] == "unknown":
            it.update(state="unknown", error=err)  # Petiht may have charged: never sent again by itself
            return
        if not job.get("paidSent") and err.get("code") in ("INTERRUPTED", "PRICE_CHANGED", *STOP_CODES):
            # Nothing was charged: the photo waits; the batch stops on a price change or an account problem.
            it.update(state="waiting", jobId=None, error=None)
            if err.get("code") == "PRICE_CHANGED":
                a.update(status="price-changed", reason={"code": "PRICE_CHANGED", "message": err.get("message", ""), "extra": {"unit": (err.get("extra") or {}).get("price")}})
            elif err.get("code") in STOP_CODES:
                a.update(status="stopped", reason=err)
            return
        if err.get("code") in STOP_CODES:
            # Petiht refused the paid call itself (for example not enough credits): nothing charged, stop here.
            it.update(state="waiting", jobId=None, error=None)
            a.update(status="stopped", reason=err)
            return
        it.update(state="failed", error=err)

    # -- family memory video (FA4) ----------------------------------------------------------
    def memory_spec(self, aid: str, body: Any) -> dict[str, Any]:
        a = self._read(aid)
        body = body if isinstance(body, dict) else {}
        ns = body.get("items")
        if not isinstance(ns, list) or not 1 <= len(ns) <= 5:
            raise PetihtError("BAD_REQUEST", "Choose 1 to 5 restored photos.")
        by_n = {i["n"]: i for i in a["items"]}
        cids = []
        for n in ns:
            it = by_n.get(n) if isinstance(n, int) and not isinstance(n, bool) else None
            if not it or it["state"] != "done" or not it.get("creationId"):
                raise PetihtError("BAD_REQUEST", "Choose photos that are restored.")
            cids.append(it["creationId"])
        return {"creationIds": cids, "prompt": _text(body.get("prompt"), 1200) or MEMORY_PROMPT,
                "duration": body.get("duration", 10), "resolution": "360p", "aspect": body.get("aspect", "9:16"),
                "title": f"{a['name']} · family memory", "archiveId": aid}

    def memory_quote(self, aid: str, body: Any) -> dict[str, Any]:
        spec = self.memory_spec(aid, body)
        q = pricing.quote(self._client(), "video", {"duration": spec["duration"], "resolution": spec["resolution"]})
        return {"credits": q["credits"], "usd": None, "source": q["source"]}

    # -- share page (FA5, rule 14) -----------------------------------------------------------
    def _export_path(self, aid: str) -> Path:
        d = self.store.root / "exports"
        d.mkdir(parents=True, exist_ok=True)
        return self.store.contained(d / f"{aid}.html", d)

    def share(self, aid: str, body: Any, gateway) -> dict[str, Any]:
        from .share import build_page

        body = body if isinstance(body, dict) else {}
        a = self._read(aid)
        chosen = body.get("items")
        if not isinstance(chosen, list) or not 1 <= len(chosen) <= MAX_PHOTOS:
            raise PetihtError("BAD_REQUEST", "Choose the photos to share.")
        by_n = {i["n"]: i for i in a["items"]}
        photos = []
        for c in chosen:
            n = c.get("n") if isinstance(c, dict) else None
            it = by_n.get(n) if isinstance(n, int) and not isinstance(n, bool) else None
            if not it or it["state"] != "done" or not it.get("creationId"):
                raise PetihtError("BAD_REQUEST", "Share restored photos only.")
            photos.append((self.creations.file_path(it["creationId"]), _text(c.get("caption"), 300)))
        title = _text(body.get("title"), 120) or a["name"]
        footer = {"en": "Restored with Petiht Studio", "fr": "Restaurées avec Petiht Studio",
                  "ht": "Restore ak Petiht Studio"}.get(self.store.settings().get("language", "en"), "Restored with Petiht Studio")
        page = build_page(title, _text(body.get("intro"), 600), photos, footer)
        path = self._export_path(aid)
        tmp = path.with_suffix(".tmp")
        tmp.write_text(page, encoding="utf-8")
        tmp.replace(path)
        share: dict[str, Any] = {"savedAt": now_iso(), "count": len(photos), "title": title, "bytes": len(page.encode("utf-8")),
                                 "artifact": None, "artifactError": None}
        if body.get("artifact") is not False:
            try:
                share["artifact"] = gateway.save_artifact(slug=f"petiht-album-{aid[3:]}", name=title, html=page,
                                                          tags=["petiht-studio", "family-archive"], description=f"{len(photos)} photos")
            except PetihtError as e:
                share["artifactError"] = {"code": e.code, "message": e.message}
        with self.store.lock(self._path(aid)):
            a = self._read(aid)
            a["share"] = share
            self._write(a)
        return {"share": share}

    def share_file(self, aid: str) -> Path:
        self._read(aid)
        p = self._export_path(aid)
        if not p.is_file():
            raise PetihtError("NOT_FOUND", "Make the share page first.")
        return p

    def memory(self, aid: str, body: Any, confirm_price: Any) -> dict[str, Any]:
        spec = self.memory_spec(aid, body)
        job = self.jobs.start("memory", spec, confirm_price)  # CONFIRM_PRICE_REQUIRED / PRICE_CHANGED before anything
        with self.store.lock(self._path(aid)):
            a = self._read(aid)
            a["memory"] = {"jobId": job["id"], "items": body["items"], "startedAt": now_iso()}
            self._write(a)
        return {"job": job}
