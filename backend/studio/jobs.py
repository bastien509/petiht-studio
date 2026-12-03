"""Background jobs: upload, (paid) generate, poll, download (R6, R8, R9, R10.4).

Why jobs: the Kiro Crew gateway stops a proxied request after 30 s, and Petiht's own
app waits up to 60-320 s on generate/run/write calls. The page starts a job and polls it.

The no-retry rule lives in ``_paid``: the job is saved as "paid call sent" before the
request leaves, the request is sent once, and a timeout or a lost answer ends the job
as ``unknown`` (Petiht may have charged), never as a retry. Polling ``status`` is free
and may repeat. Jobs that were mid-poll when the process stopped are resumed by
polling only; a job that stopped while its paid call was in flight stays ``unknown``.

Job tools:
  restore        ai/goat/upload -> ai/quick-post/generate (price_seen) -> ai/goat/status
  batch_restore  the restore steps for each photo in order, keeps going when one fails
  video          [ai/petiht-pro/upload] -> ai/petiht-pro/generate (feature kreyol) -> ai/petiht-pro/status
  memory         ai/petiht-pro/generate (feature reference: image_url + ref_urls, restored photos) -> ai/petiht-pro/status
  telenovela     ai/telenovela/episode-generate -> ai/telenovela/episode-status
  skill          data/upload per image input -> ai/skills/run -> ai/skills/status
  tn_write       ai/telenovela/episode-write              (free AI call)
  tn_describe    ai/petiht-pro/upload -> ai/telenovela/character-describe (free AI call)
"""
from __future__ import annotations

import logging
import re
import threading
import time
import urllib.parse
from typing import Any, Callable

from . import pricing
from .brandkit import BrandKit
from .creations import Creations, now_iso
from .petiht import IMAGE_CTYPE, PetihtClient, PetihtError
from .store import ID_RE, DataStore, new_id
from .telenovela import clean_lines

log = logging.getLogger("petiht-studio.jobs")

PAID_TOOLS = ("restore", "batch_restore", "video", "image", "story", "telenovela", "skill", "memory")
FREE_TOOLS = ("tn_write", "tn_describe", "story_analyze")
STORY_MAX_CAST = 4
MEMORY_MAX_PHOTOS = 5  # image_url + up to 4 ref_urls (petiht_pro.php)


def _petiht_https(url: str) -> bool:
    """A media URL Petiht returned for an upload: https on petiht.com or a subdomain."""
    p = urllib.parse.urlsplit(url)
    h = (p.hostname or "").lower()
    return p.scheme in ("https", "http") and bool(h) and (h == "petiht.com" or h.endswith(".petiht.com") or h in ("127.0.0.1", "localhost"))


ACTIVE = ("queued", "uploading", "checking-price", "generating", "polling", "downloading")
FINAL = ("done", "failed", "unknown", "partly-done")
UNKNOWN_MSG = (
    "Petiht did not answer after the request was sent, so it may have started and charged. "
    "Check your Petiht gallery before trying again. Petiht Studio never sends a paid request twice."
)
RESTORE_MAX_WORDS = 50
MAX_BATCH = 50


class _Stop(Exception):
    """Internal: end the job with this state."""

    def __init__(self, state: str, code: str, message: str, extra: dict[str, Any] | None = None) -> None:
        super().__init__(message)
        self.state, self.code, self.message, self.extra = state, code, message, extra or {}


def _words(s: str) -> int:
    return len(re.findall(r"\S+", s or ""))


def _text(v: Any, n: int) -> str:
    return re.sub(r"\s+", " ", v if isinstance(v, str) else "").strip()[:n]


def video_prompt(user: str, duration: int) -> str:
    """Same composition as the Flutter Video kreyol screen (_composedPrompt)."""
    return " ".join([
        f"[0-{duration}s] {user}",
        "Haitian Creole (Kreyòl ayisyen) video. If anyone speaks, they speak Haitian Creole, not French, not English.",
        "Clear speech, accurate lip-sync, natural motion. No on-screen subtitles.",
    ])


class JobManager:
    def __init__(
        self,
        store: DataStore,
        client: Callable[[], PetihtClient],
        creations: Creations,
        brandkit: BrandKit,
        *,
        owner: str = "server",
        poll_scale: float = 1.0,
        max_polls: int = 120,
        workers: int = 2,
        on_error: Callable[[PetihtError], None] | None = None,
    ) -> None:
        self.store = store
        self._client = client
        self.creations = creations
        self.brandkit = brandkit
        self.owner = owner
        self.poll_scale = poll_scale
        self.max_polls = max_polls
        # Daemon threads behind a semaphore, not a ThreadPoolExecutor: Python joins executor
        # threads at exit, so one job waiting on Petiht would keep the process alive. Job
        # state is on disk and resume_all() picks polling back up after a restart.
        self._slots = threading.Semaphore(workers)
        self._closed = False
        self._active: set[str] = set()
        self._lock = threading.RLock()
        self._on_error = on_error or (lambda e: None)

    def close(self) -> None:
        self._closed = True

    # -- persistence ------------------------------------------------------
    def _path(self, jid: str):
        if not ID_RE.match(jid or ""):
            raise PetihtError("NOT_FOUND", "That job is not here.")
        return self.store.jobs_dir / f"{jid}.json"

    def _save(self, job: dict[str, Any]) -> None:
        job["updatedAt"] = now_iso()
        self.store.write_json(self._path(job["id"]), job)

    def _set(self, job: dict[str, Any], **changes: Any) -> None:
        job.update(changes)
        self._save(job)

    def get(self, jid: str, *, resume: bool = True) -> dict[str, Any]:
        job = self.store.read_json(self._path(jid), None)
        if not job:
            raise PetihtError("NOT_FOUND", "That job is not here.")
        if resume:
            self._maybe_resume(job)
        return public(job)

    def list(self, limit: int = 30) -> list[dict[str, Any]]:
        jobs = [self.store.read_json(p, None) for p in self.store.jobs_dir.glob("job-*.json")]
        jobs = [j for j in jobs if isinstance(j, dict)]
        jobs.sort(key=lambda j: j.get("createdAt", ""), reverse=True)
        return [public(j) for j in jobs[:limit]]

    # -- start ------------------------------------------------------------
    def start(self, tool: str, spec: dict[str, Any], confirm_price: Any = None) -> dict[str, Any]:
        if tool not in PAID_TOOLS + FREE_TOOLS:
            raise PetihtError("BAD_REQUEST", "Unknown tool.")
        spec = self._validate(tool, spec)
        client = self._client()  # NOT_CONFIGURED / NOT_SIGNED_IN before anything else
        price = None
        if tool in PAID_TOOLS:
            # Refuse at once without a matching confirmation; nothing is queued, nothing paid.
            q = pricing.confirm(client, _price_tool(tool), _price_opts(tool, spec), confirm_price)
            price = {"credits": q["credits"], "usd": q.get("usd"), "source": q["source"]}
            if tool == "batch_restore":
                price["count"] = len(spec["photoIds"])
        jid = new_id("job")
        job: dict[str, Any] = {
            "id": jid, "tool": tool, "state": "queued", "step": "queued", "owner": self.owner,
            "createdAt": now_iso(), "spec": spec, "price": price, "confirmedPrice": price["credits"] if price else None,
            "paidSent": False, "generationId": None, "runId": None, "outputUrls": [], "creationIds": [], "error": None,
            "result": None, "charged": None,
        }
        if tool == "batch_restore":
            job["batch"] = {
                "total": len(spec["photoIds"]), "done": 0, "failed": 0,
                "items": [{"photoId": p, "name": spec["names"].get(p, p), "state": "waiting"} for p in spec["photoIds"]],
            }
        self._save(job)
        self._submit(job)
        return public(job)

    def _submit(self, job: dict[str, Any]) -> None:
        with self._lock:
            if job["id"] in self._active:
                return
            self._active.add(job["id"])
        threading.Thread(target=self._slot_run, args=(job["id"],), name=f"petiht-{self.owner}-{job['id']}", daemon=True).start()

    def _slot_run(self, jid: str) -> None:
        with self._slots:
            if self._closed:
                with self._lock:
                    self._active.discard(jid)
                return
            self._run(jid)

    def _validate(self, tool: str, spec: dict[str, Any]) -> dict[str, Any]:
        if not isinstance(spec, dict):
            raise PetihtError("BAD_REQUEST", "spec must be an object")
        use = spec.get("useBrandKit") is True
        if tool in ("restore", "batch_restore"):
            prompt = self.brandkit.apply(_text(spec.get("prompt"), 600), use)
            if _words(prompt) > RESTORE_MAX_WORDS:
                raise PetihtError("BAD_REQUEST", f"Keep the request to {RESTORE_MAX_WORDS} words or fewer (Brand kit included).")
            aspects = spec.get("aspects") if isinstance(spec.get("aspects"), dict) else {}
            if tool == "restore":
                pid = spec.get("photoId")
                meta, _ = self.store.photo(pid)
                return {"photoId": pid, "name": meta["name"], "prompt": prompt, "useBrandKit": use,
                        "aspect": _aspect_restore(spec.get("aspect") or aspects.get(pid)), **_links(spec)}
            ids = spec.get("photoIds")
            if not isinstance(ids, list) or not ids or len(ids) > MAX_BATCH:
                raise PetihtError("BAD_REQUEST", f"Add between 1 and {MAX_BATCH} photos.")
            names = {}
            for pid in ids:
                names[pid] = self.store.photo(pid)[0]["name"]
            return {"photoIds": list(dict.fromkeys(ids)), "names": names, "prompt": prompt, "useBrandKit": use,
                    "aspects": {p: _aspect_restore(aspects.get(p)) for p in ids}}
        if tool == "video":
            d, r = pricing.video_options(spec)
            a = spec.get("aspect", "9:16")
            if a not in pricing.ASPECTS_VIDEO:
                raise PetihtError("BAD_REQUEST", "Choose 9:16, 16:9 or 1:1.")
            user = self.brandkit.apply(_text(spec.get("prompt"), 1500), use)
            if not user:
                raise PetihtError("BAD_REQUEST", "Describe the video.")
            pid = spec.get("photoId") or None
            if pid:
                meta, _ = self.store.photo(pid)
                if meta["type"] == "gif":
                    raise PetihtError("BAD_IMAGE", "Video needs a JPG, PNG or WebP photo.")
            return {"photoId": pid, "prompt": user, "useBrandKit": use, "duration": d, "resolution": r, "aspect": a,
                    "title": _text(spec.get("title"), 120), **_links(spec)}
        if tool == "memory":
            d, r = pricing.video_options(spec)
            a = spec.get("aspect", "9:16")
            if a not in pricing.ASPECTS_VIDEO:
                raise PetihtError("BAD_REQUEST", "Choose 9:16, 16:9 or 1:1.")
            ids = spec.get("creationIds")
            if not isinstance(ids, list) or not 1 <= len(ids) <= MEMORY_MAX_PHOTOS:
                raise PetihtError("BAD_REQUEST", f"Choose 1 to {MEMORY_MAX_PHOTOS} restored photos.")
            urls = []
            for cid in dict.fromkeys(ids):
                meta = self.creations.get(cid)
                url = meta.get("remoteUrl") or ""
                if meta.get("kind") != "photo" or not _petiht_https(url):
                    raise PetihtError("BAD_REQUEST", "Use restored photos that are on Petiht.")
                urls.append(url)
            prompt = _text(spec.get("prompt"), 1200)
            if not prompt:
                raise PetihtError("BAD_REQUEST", "Describe the video.")
            return {"creationIds": list(dict.fromkeys(ids)), "imageUrls": urls, "prompt": prompt, "duration": d, "resolution": r,
                    "aspect": a, "title": _text(spec.get("title"), 120), **_links(spec)}
        if tool == "story_analyze":
            pid = spec.get("photoId")
            meta, _ = self.store.photo(pid)
            if meta["type"] == "gif":
                raise PetihtError("BAD_IMAGE", "Story video needs a JPG, PNG or WebP photo.")
            return {"photoId": pid}
        if tool == "story":
            d, r = pricing.video_options(spec)
            a = spec.get("aspect", "9:16")
            if a not in pricing.ASPECTS_VIDEO:
                raise PetihtError("BAD_REQUEST", "Choose 9:16, 16:9 or 1:1.")
            url = _text(spec.get("imageUrl"), 800)
            if not _petiht_https(url):
                raise PetihtError("BAD_REQUEST", "Add the photo again: Petiht did not return it.")
            chars = spec.get("characters") if isinstance(spec.get("characters"), list) else []
            cast = []
            for i, c in enumerate(chars[:STORY_MAX_CAST], 1):
                c = c if isinstance(c, dict) else {}
                desc = _text(c.get("description"), 400)
                silent = c.get("silent") is True
                speech = "" if silent else _text(c.get("speech"), 400)
                if not desc:
                    raise PetihtError("BAD_REQUEST", f"Describe Person {i}.")
                if not silent and not speech:
                    raise PetihtError("BAD_REQUEST", f"Write what Person {i} says, or mark them silent.")
                cast.append({"description": desc, "silent": silent, "speech": speech})
            if not cast:
                raise PetihtError("BAD_REQUEST", "Add at least one person.")
            actions = _text(spec.get("actions"), 1000)
            if not actions:
                raise PetihtError("BAD_REQUEST", "Write what happens in the video.")
            for m in re.finditer(r"@person\s*(\d+)", actions, re.I):
                if not 1 <= int(m.group(1)) <= len(cast):
                    raise PetihtError("BAD_REQUEST", f"@Person{m.group(1)} is not in the cast.")
            return {"imageUrl": url, "scene": _text(spec.get("scene"), 1200), "environment": _text(spec.get("environment"), 600),
                    "characters": cast, "actions": actions, "duration": d, "resolution": r, "aspect": a}
        if tool == "image":
            a = spec.get("aspect", "1:1")
            if a not in pricing.ASPECTS_IMAGE:
                raise PetihtError("BAD_REQUEST", "Choose 1:1, 3:4, 4:3, 9:16 or 16:9.")
            tier = spec.get("tier", "standard")
            if tier not in pricing.IMAGE_TIERS:
                raise PetihtError("BAD_REQUEST", "Choose the standard or the high quality picture.")
            prompt = self.brandkit.apply(_text(spec.get("prompt"), 1500), use)
            if not prompt:
                raise PetihtError("BAD_REQUEST", "Describe the picture.")
            return {"prompt": prompt, "useBrandKit": use, "aspect": a, "tier": tier, "title": _text(spec.get("title"), 120),
                    **_links(spec)}
        if tool == "telenovela":
            d, r = pricing.video_options(spec)
            a = spec.get("aspect", "9:16")
            if a not in pricing.ASPECTS_VIDEO:
                raise PetihtError("BAD_REQUEST", "Choose 9:16, 16:9 or 1:1.")
            eid = _pos_int(spec.get("episodeId"), "episodeId")
            out = {"episodeId": eid, "duration": d, "resolution": r, "aspect": a,
                   "title": _text(spec.get("title"), 120) or f"Episode {eid}"}
            if "scene" in spec:
                out["scene"] = _text(spec.get("scene"), 1200)
            if "lines" in spec:
                out["lines"] = clean_lines(spec.get("lines"))
            return out
        if tool == "skill":
            slug = spec.get("slug")
            if not isinstance(slug, str) or not re.fullmatch(r"[a-z0-9-]{2,64}", slug):
                raise PetihtError("BAD_REQUEST", "Choose a skill.")
            inputs = spec.get("inputs") if isinstance(spec.get("inputs"), dict) else {}
            clean = {}
            for k, v in list(inputs.items())[:20]:
                if isinstance(k, str) and re.fullmatch(r"[a-z0-9_]{1,32}", k) and isinstance(v, str):
                    clean[k] = v[:300]
            return {"slug": slug, "inputs": clean, "title": _text(spec.get("title"), 120)}
        if tool == "tn_write":
            d, _ = pricing.video_options({**spec, "resolution": "360p"})
            idea = _text(spec.get("idea"), 600)
            if not idea:
                raise PetihtError("BAD_REQUEST", "Write what happens in this episode.")
            return {"episodeId": _pos_int(spec.get("episodeId"), "episodeId"), "idea": idea, "duration": d}
        if tool == "tn_describe":
            pid = spec.get("photoId")
            meta, _ = self.store.photo(pid)
            if meta["type"] == "gif":
                raise PetihtError("BAD_IMAGE", "Use a JPG, PNG or WebP photo.")
            return {"seriesId": _pos_int(spec.get("seriesId"), "seriesId"), "photoId": pid}
        raise PetihtError("BAD_REQUEST", "Unknown tool.")

    # -- running -----------------------------------------------------------
    def _run(self, jid: str) -> None:
        job = self.store.read_json(self._path(jid), None)
        try:
            if not job:
                return
            getattr(self, f"_run_{job['tool']}")(job)
        except _Stop as s:
            self._set(job, state=s.state, step=s.state, error={"code": s.code, "message": s.message, **({"extra": s.extra} if s.extra else {})})
        except PetihtError as e:
            self._on_error(e)
            self._set(job, state="failed", step="failed", error=e.to_dict())
        except Exception:  # noqa: BLE001
            log.exception("job %s crashed", jid)
            if job:
                state = "unknown" if job.get("paidSent") and not job.get("generationId") and not job.get("runId") else "failed"
                try:
                    self._set(job, state=state, step=state, error={"code": "INTERNAL", "message": "Something went wrong in Petiht Studio."})
                except Exception:  # noqa: BLE001
                    log.exception("job %s: could not record the failure", jid)
        finally:
            with self._lock:
                self._active.discard(jid)

    def _sleep(self, seconds: float) -> None:
        if self.poll_scale > 0:
            time.sleep(seconds * self.poll_scale)

    def _paid(self, job: dict[str, Any], call: Callable[[], dict[str, Any]]) -> dict[str, Any]:
        """Send a paid request exactly once."""
        if job.get("paidSent"):
            raise _Stop("unknown", "UNKNOWN", UNKNOWN_MSG)
        self._set(job, state="generating", step="paid-request-sent", paidSent=True, paidSentAt=now_iso())
        try:
            return call()
        except PetihtError as e:
            if e.code in ("PETIHT_TIMEOUT", "PETIHT_UNREACHABLE"):
                raise _Stop("unknown", "UNKNOWN", UNKNOWN_MSG) from None
            # Petiht refused before charging (price, credits, validation): nothing to check.
            self._on_error(e)
            raise _Stop("failed", e.code, e.message, e.extra) from None

    def _recheck_price(self, job: dict[str, Any], client: PetihtClient) -> dict[str, Any]:
        self._set(job, state="checking-price", step="checking-price")
        try:
            return pricing.confirm(client, _price_tool(job["tool"]), _price_opts(job["tool"], job["spec"]), job["confirmedPrice"])
        except PetihtError as e:
            raise _Stop("failed", e.code, e.message, e.extra) from None

    def _upload_photo(self, job: dict[str, Any], client: PetihtClient, pid: str, endpoint: str) -> str:
        meta, data = self.store.photo(pid)
        self._set(job, state="uploading", step=f"uploading {meta['name']}")
        filename = f"photo.{meta['type']}"
        fields = None
        if endpoint == "data/upload":
            # Same fields as the Flutter uploadImage() helper (utilities/functions.dart).
            fields = {"type": "photos", "handle": "publisher", "multiple": "false", "name": filename,
                      "guid": new_id("g")}
        out = client.upload(endpoint, filename=filename, data=data, content_type=IMAGE_CTYPE[meta["type"]], fields=fields)
        d = out.get("data")
        url = d if endpoint == "data/upload" else (d or {}).get("url") if isinstance(d, dict) else None
        if not isinstance(url, str) or not url:
            raise PetihtError("PETIHT_ERROR", "Petiht did not accept the photo. Try another one.")
        if endpoint != "data/upload":
            self.store.remember_media_host(urllib.parse.urlsplit(url).hostname or "")
        return url

    def _poll(self, job: dict[str, Any], every: float, check: Callable[[], tuple[str, Any]]) -> Any:
        self._set(job, state="polling", step="making")
        for i in range(self.max_polls):
            self._sleep(every)
            try:
                state, value = check()
            except PetihtError as e:
                if e.code in ("PETIHT_TIMEOUT", "PETIHT_UNREACHABLE"):
                    continue  # status is free to ask again
                raise
            job["polls"] = i + 1
            if state == "done":
                return value
            if state == "failed":
                raise _Stop("failed", "GENERATION_FAILED", value or "Petiht could not make it. Petiht refunds failed generations.")
            if i % 5 == 0:
                self._save(job)
        raise _Stop("unknown", "STILL_MAKING", "Petiht is still making it. It will appear in your Petiht gallery when it is ready.")

    def _keep(self, job: dict[str, Any], urls: list[str], *, kind: str, title: str, prompt: str) -> list[str]:
        self._set(job, state="downloading", step="downloading", outputUrls=urls)
        client = self._client()
        ids = []
        for url in urls:
            cid = self.creations.reserve_id()
            try:
                path, _ = client.download(url, self.store.creations_dir, cid)
            except PetihtError as e:
                # Made and paid: keep the record with its Petiht link even if the copy failed.
                item = self.creations.add(kind=kind, tool=job["tool"], title=title, prompt=prompt, file=None,
                                          remote_url=url, job_id=job["id"], source=self.owner, cid=cid)
                job.setdefault("warnings", []).append(e.message)
                ids.append(item["id"])
                continue
            item = self.creations.add(kind=kind, tool=job["tool"], title=title, prompt=prompt, file=path,
                                      remote_url=url, job_id=job["id"], source=self.owner, cid=cid)
            ids.append(item["id"])
        self.creations.invalidate_remote()
        return ids

    # restore ---------------------------------------------------------------
    def _restore_one(self, job: dict[str, Any], client: PetihtClient, pid: str, aspect: str, name: str) -> list[str]:
        url = self._upload_photo(job, client, pid, "ai/goat/upload")
        q = self._recheck_price(job, client)
        ans = self._paid(job, lambda: client.post(
            "ai/quick-post/generate",
            {"image_url": url, "prompt": job["spec"]["prompt"], "aspect_ratio": aspect, "price_seen": q["usd"]},
            timeout=120,
        ))
        gid = (ans.get("data") or {}).get("generation_id")
        if not gid:
            raise _Stop("unknown", "UNKNOWN", UNKNOWN_MSG)
        self._set(job, generationId=gid, charged=(ans.get("data") or {}).get("cost_agc"))
        out = self._poll(job, 3, lambda: _goat_state(client.post("ai/goat/status", {"generation_id": gid})))
        return self._keep(job, [out], kind="photo", title=f"Restored · {name}", prompt=job["spec"]["prompt"])

    def _run_restore(self, job: dict[str, Any]) -> None:
        client = self._client()
        s = job["spec"]
        if job.get("generationId"):  # resumed after a restart: poll only
            gid = job["generationId"]
            out = self._poll(job, 3, lambda: _goat_state(client.post("ai/goat/status", {"generation_id": gid})))
            ids = self._keep(job, [out], kind="photo", title=f"Restored · {s['name']}", prompt=s["prompt"])
        else:
            ids = self._restore_one(job, client, s["photoId"], s["aspect"], s["name"])
        self._set(job, state="done", step="done", creationIds=ids)

    def _run_batch_restore(self, job: dict[str, Any]) -> None:
        client = self._client()
        s = job["spec"]
        b = job["batch"]
        for item in b["items"]:
            if item["state"] != "waiting":
                continue
            item["state"] = "working"
            job.update(paidSent=False, generationId=None, step=f"photo {b['done'] + b['failed'] + 1} of {b['total']}")
            self._save(job)
            try:
                ids = self._restore_one(job, client, item["photoId"], s["aspects"].get(item["photoId"], "3:4"), item["name"])
                item.update(state="done", creationIds=ids)
                b["done"] += 1
                job["creationIds"] = job.get("creationIds", []) + ids
            except _Stop as st:
                item.update(state=st.state, error={"code": st.code, "message": st.message})
                b["failed"] += 1
                if st.code in ("PRICE_CHANGED", "NOT_ENOUGH_CREDITS", "NOT_SIGNED_IN", "BAD_API_KEY", "UNKNOWN"):
                    # Do not keep spending: the price moved, the money ran out, the sign-in broke,
                    # or a paid answer was lost. The remaining photos are left unstarted.
                    for rest in b["items"]:
                        if rest["state"] == "waiting":
                            rest.update(state="not-started")
                    self._save(job)
                    break
            except PetihtError as e:
                item.update(state="failed", error=e.to_dict())
                b["failed"] += 1
                if e.code in ("NOT_SIGNED_IN", "BAD_API_KEY"):
                    self._on_error(e)
                    for rest in b["items"]:
                        if rest["state"] == "waiting":
                            rest.update(state="not-started")
                    self._save(job)
                    break
            self._save(job)
        final = "done" if b["failed"] == 0 else ("failed" if b["done"] == 0 else "partly-done")
        self._set(job, state=final, step=final, paidSent=False, generationId=None)

    # video -----------------------------------------------------------------
    def _run_video(self, job: dict[str, Any]) -> None:
        client = self._client()
        s = job["spec"]
        gid = job.get("generationId")
        if not gid:
            img = self._upload_photo(job, client, s["photoId"], "ai/petiht-pro/upload") if s.get("photoId") else ""
            self._recheck_price(job, client)
            body = {"feature": "kreyol", "prompt": video_prompt(s["prompt"], s["duration"]), "duration": s["duration"],
                    "aspect_ratio": s["aspect"], "resolution": s["resolution"]}
            if img:
                body["image_url"] = img
            ans = self._paid(job, lambda: client.post("ai/petiht-pro/generate", body, timeout=60))
            gid = (ans.get("data") or {}).get("generation_id")
            if not gid:
                raise _Stop("unknown", "UNKNOWN", UNKNOWN_MSG)
            self._set(job, generationId=gid, charged=(ans.get("data") or {}).get("cost"))
        out = self._poll(job, 5, lambda: _ppv_state(client.post("ai/petiht-pro/status", {"generation_id": gid})))
        ids = self._keep(job, [out], kind="video", title=s.get("title") or _short(s["prompt"]), prompt=s["prompt"])
        self._set(job, state="done", step="done", creationIds=ids)

    # family memory video: several restored photos, one video -------------------------
    def _run_memory(self, job: dict[str, Any]) -> None:
        client = self._client()
        s = job["spec"]
        gid = job.get("generationId")
        if not gid:
            self._recheck_price(job, client)
            # The fields petiht_pro.php reads for feature "reference": image_url and up to 4 ref_urls, the user's own uploads.
            body = {"feature": "reference", "prompt": s["prompt"], "image_url": s["imageUrls"][0], "ref_urls": s["imageUrls"][1:],
                    "duration": s["duration"], "aspect_ratio": s["aspect"], "resolution": s["resolution"]}
            ans = self._paid(job, lambda: client.post("ai/petiht-pro/generate", body, timeout=60))
            gid = (ans.get("data") or {}).get("generation_id")
            if not gid:
                raise _Stop("unknown", "UNKNOWN", UNKNOWN_MSG)
            self._set(job, generationId=gid, charged=(ans.get("data") or {}).get("cost"))
        out = self._poll(job, 5, lambda: _ppv_state(client.post("ai/petiht-pro/status", {"generation_id": gid})))
        ids = self._keep(job, [out], kind="video", title=s.get("title") or "Family memory", prompt=s["prompt"])
        self._set(job, state="done", step="done", creationIds=ids)

    # story video (Story Studio, Pro) ---------------------------------------------
    def _run_story_analyze(self, job: dict[str, Any]) -> None:
        client = self._client()
        s = job["spec"]
        url = self._upload_photo(job, client, s["photoId"], "ai/petiht-pro/upload")
        self._set(job, state="generating", step="describing", result={"imageUrl": url})
        d = client.post("ai/story-studio/analyze", {"image_url": url}, timeout=120).get("data") or {}
        people = []
        for p in (d.get("people") if isinstance(d.get("people"), list) else [])[:STORY_MAX_CAST]:
            if isinstance(p, dict) and str(p.get("description") or "").strip():
                desc = str(p["description"]).strip()
                pos = str(p.get("position") or "").strip()
                people.append(f"{desc} ({pos})" if pos else desc)
        self._set(job, state="done", step="done", result={
            "imageUrl": url, "scene": str(d.get("scene") or ""), "environment": str(d.get("environment") or ""), "people": people})

    def _run_story(self, job: dict[str, Any]) -> None:
        client = self._client()
        s = job["spec"]
        gid = job.get("generationId")
        if not gid:
            self._recheck_price(job, client)
            body = {"image_url": s["imageUrl"], "scene": s["scene"], "environment": s["environment"],
                    "characters": s["characters"], "actions": s["actions"], "duration": s["duration"],
                    "aspect_ratio": s["aspect"], "resolution": s["resolution"]}
            ans = self._paid(job, lambda: client.post("ai/story-studio/generate", body, timeout=60))
            gid = (ans.get("data") or {}).get("generation_id")
            if not gid:
                raise _Stop("unknown", "UNKNOWN", UNKNOWN_MSG)
            self._set(job, generationId=gid, charged=(ans.get("data") or {}).get("cost"))
        out = self._poll(job, 5, lambda: _ppv_state(client.post("ai/petiht-pro/status", {"generation_id": gid})))
        ids = self._keep(job, [out], kind="video", title=_short(s["actions"]), prompt=s["actions"])
        self._set(job, state="done", step="done", creationIds=ids)

    # image (text to picture) ---------------------------------------------------
    def _run_image(self, job: dict[str, Any]) -> None:
        client = self._client()
        s = job["spec"]
        gid = job.get("generationId")
        if not gid:
            self._recheck_price(job, client)
            # The same fields as the Flutter app (luxury_images_screen.dart).
            body = {"prompt": s["prompt"], "tier": s["tier"], "aspect_ratio": s["aspect"], "resolution": "2k"}
            ans = self._paid(job, lambda: client.post("ai/goat/generate-image", body, timeout=120))
            d = ans.get("data") or {}
            gid = d.get("generation_id")
            if not gid:
                raise _Stop("unknown", "UNKNOWN", UNKNOWN_MSG)
            self._set(job, generationId=gid, charged=d.get("cost_agc"))
        out = self._poll(job, 3, lambda: _goat_state(client.post("ai/goat/status", {"generation_id": gid})))
        ids = self._keep(job, [out], kind="photo", title=s.get("title") or _short(s["prompt"]), prompt=s["prompt"])
        self._set(job, state="done", step="done", creationIds=ids)

    # telenovela -------------------------------------------------------------
    def _run_telenovela(self, job: dict[str, Any]) -> None:
        client = self._client()
        s = job["spec"]
        eid = s["episodeId"]
        if not job.get("generationId"):
            self._recheck_price(job, client)
            body = {"id": eid, "aspect_ratio": s["aspect"], "resolution": s["resolution"], "duration": s["duration"]}
            for k in ("scene", "lines"):
                if k in s:
                    body[k] = s[k]
            ans = self._paid(job, lambda: client.post("ai/telenovela/episode-generate", body, timeout=60))
            d = ans.get("data") or {}
            if not d.get("generation_id"):
                raise _Stop("unknown", "UNKNOWN", UNKNOWN_MSG)
            ep = d.get("episode") or {}
            self._set(job, generationId=d["generation_id"], charged=d.get("cost"),
                      episode={"number": ep.get("number"), "title": ep.get("title")})
        out = self._poll(job, 6, lambda: _episode_state(client.post("ai/telenovela/episode-status", {"id": eid})))
        ep = job.get("episode") or {}
        title = f"Episode {ep.get('number') or ''} · {ep.get('title') or s['title']}".replace("  ", " ")
        ids = self._keep(job, [out], kind="episode", title=title, prompt=s.get("scene", ""))
        self._set(job, state="done", step="done", creationIds=ids)

    # skill -----------------------------------------------------------------
    def _run_skill(self, job: dict[str, Any]) -> None:
        client = self._client()
        s = job["spec"]
        rid = job.get("runId")
        if not rid:
            q = self._recheck_price(job, client)
            skill = q["skill"]
            inputs: dict[str, str] = {}
            for spec_in in skill.get("inputs") or []:
                key, typ = spec_in.get("key"), spec_in.get("type")
                val = s["inputs"].get(key, "")
                if typ == "image":
                    if val:
                        inputs[key] = self._upload_photo(job, client, val, "data/upload")
                    elif spec_in.get("required"):
                        raise _Stop("failed", "BAD_REQUEST", "Add a photo to continue.")
                elif typ in ("text", "choice", "date"):
                    if val:
                        inputs[key] = val
                else:
                    raise _Stop("failed", "BAD_REQUEST", "This skill needs something Petiht Studio cannot send yet.")
            # client_request_id = the job id: Petiht's own idempotency guard (skills.php) on top of ours.
            ans = self._paid(job, lambda: client.post(
                "ai/skills/run", {"slug": s["slug"], "client_request_id": job["id"], "inputs": inputs}, timeout=25))
            run = (ans.get("data") or {}).get("run") or {}
            rid = run.get("run_id")
            if not rid:
                raise _Stop("unknown", "UNKNOWN", UNKNOWN_MSG)
            self._set(job, runId=rid, charged=run.get("cost_credits"))
            first = _run_state({"data": {"run": run}})
            if first[0] == "done":
                urls = first[1]
                ids = self._keep(job, urls, kind="photo", title=run.get("title") or s["title"] or "Petiht skill", prompt="")
                self._set(job, state="done", step="done", creationIds=ids)
                return
            if first[0] == "failed":
                raise _Stop("failed", "GENERATION_FAILED", first[1])
        urls = self._poll(job, 3, lambda: _run_state(client.get("ai/skills/status", {"run_id": rid})))
        ids = self._keep(job, urls, kind="photo", title=s["title"] or "Petiht skill", prompt="")
        self._set(job, state="done", step="done", creationIds=ids)

    # free AI tasks -----------------------------------------------------------
    def _run_tn_write(self, job: dict[str, Any]) -> None:
        client = self._client()
        s = job["spec"]
        self._set(job, state="generating", step="writing")
        d = client.post("ai/telenovela/episode-write", {"id": s["episodeId"], "idea": s["idea"], "duration": s["duration"]},
                        timeout=150).get("data") or {}
        self._set(job, state="done", step="done", result={"episode": d})

    def _run_tn_describe(self, job: dict[str, Any]) -> None:
        client = self._client()
        s = job["spec"]
        url = self._upload_photo(job, client, s["photoId"], "ai/petiht-pro/upload")
        self._set(job, state="generating", step="describing", result={"photoUrl": url})
        d = client.post("ai/telenovela/character-describe", {"series_id": s["seriesId"], "photo_url": url},
                        timeout=120).get("data") or {}
        self._set(job, state="done", step="done", result={"photoUrl": url, "description": str(d.get("description") or "")})

    # -- resume ------------------------------------------------------------
    def _maybe_resume(self, job: dict[str, Any]) -> None:
        if job.get("state") not in ACTIVE:
            return
        if job.get("owner") != self.owner:
            # The other process (an MCP server that has exited, or the backend) left it.
            # Take it over only when it has not moved for 5 minutes, and only to poll.
            if not _stale(job.get("updatedAt"), 300) or not (job.get("generationId") or job.get("runId")):
                return
            job["owner"] = self.owner
        with self._lock:
            if job["id"] in self._active:
                return
        pollable = job.get("generationId") or job.get("runId")
        if pollable and job["tool"] in ("restore", "video", "telenovela", "skill", "memory", "image"):
            self._submit(job)
        elif job.get("paidSent"):
            self._set(job, state="unknown", step="unknown", error={"code": "UNKNOWN", "message": UNKNOWN_MSG})
        elif job["tool"] == "batch_restore":
            return  # a batch resumes only when its owner restarts it (resume_all)
        else:
            self._set(job, state="failed", step="failed",
                      error={"code": "INTERRUPTED", "message": "Petiht Studio stopped before this started. Nothing was charged."})

    def resume_all(self) -> None:
        """At start-up: poll on for this owner's jobs; never re-send a paid request."""
        for p in self.store.jobs_dir.glob("job-*.json"):
            job = self.store.read_json(p, None)
            if not isinstance(job, dict) or job.get("state") not in ACTIVE or job.get("owner") != self.owner:
                continue
            if job["tool"] == "batch_restore":
                if job.get("paidSent") and not job.get("generationId"):
                    for it in job["batch"]["items"]:
                        if it["state"] == "working":
                            it.update(state="unknown", error={"code": "UNKNOWN", "message": UNKNOWN_MSG})
                            job["batch"]["failed"] += 1
                for it in job["batch"]["items"]:
                    if it["state"] in ("waiting", "working"):
                        it.update(state="not-started")
                b = job["batch"]
                final = "done" if b["failed"] == 0 and all(i["state"] == "done" for i in b["items"]) else "partly-done"
                self._set(job, state=final if b["done"] else "failed", step="stopped",
                          error={"code": "INTERRUPTED", "message": "Petiht Studio stopped during the batch. Photos not started were not charged."})
                continue
            self._maybe_resume(job)


def public(job: dict[str, Any]) -> dict[str, Any]:
    out = {k: job.get(k) for k in ("id", "tool", "state", "step", "createdAt", "updatedAt", "price", "charged",
                                   "error", "creationIds", "result", "batch", "warnings", "owner")}
    out["paidSent"] = bool(job.get("paidSent"))
    out["spec"] = {k: v for k, v in (job.get("spec") or {}).items() if k not in ("names",)}
    out["active"] = job.get("state") in ACTIVE
    return out


def _stale(iso: Any, seconds: float) -> bool:
    from datetime import datetime, timezone

    try:
        t = datetime.strptime(str(iso), "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
    except ValueError:
        return False
    return (datetime.now(timezone.utc) - t).total_seconds() > seconds


def _pos_int(v: Any, what: str) -> int:
    try:
        i = int(v)
    except (TypeError, ValueError):
        i = 0
    if i <= 0:
        raise PetihtError("BAD_REQUEST", f"'{what}' must be a positive number")
    return i


def _aspect_restore(a: Any) -> str:
    return a if a in ("3:4", "4:3") else "3:4"


def _short(s: str) -> str:
    s = s.strip()
    return (s[:57] + "…") if len(s) > 60 else s or "Petiht video"


def _price_tool(tool: str) -> str:
    # Story Studio runs through the Video kreyol pipeline at the same price (story_studio.php).
    return {"batch_restore": "restore", "story": "video", "memory": "video"}.get(tool, tool)


def _links(spec: dict[str, Any]) -> dict[str, Any]:
    """Which plan item or schedule run a job belongs to (set by the backend, never priced)."""
    out = {}
    for k in ("planId", "planItem", "scheduleId", "runId", "archiveId"):
        v = spec.get(k)
        if isinstance(v, (str, int)) and not isinstance(v, bool) and len(str(v)) <= 64:
            out[k] = v
    return out


def _price_opts(tool: str, spec: dict[str, Any]) -> dict[str, Any]:
    if tool == "image":
        return {"tier": spec["tier"]}
    if tool in ("video", "story", "telenovela", "memory"):
        return {"duration": spec["duration"], "resolution": spec["resolution"]}
    if tool == "skill":
        return {"slug": spec["slug"]}
    return {}


def _goat_state(ans: dict[str, Any]) -> tuple[str, Any]:
    d = ans.get("data") or {}
    st = d.get("status")
    if st == "completed" and d.get("output_url"):
        return "done", d["output_url"]
    if st == "failed":
        return "failed", d.get("error_message")
    return "running", None


def _ppv_state(ans: dict[str, Any]) -> tuple[str, Any]:
    return _goat_state(ans)


def _episode_state(ans: dict[str, Any]) -> tuple[str, Any]:
    d = ans.get("data") or {}
    if d.get("status") == "done" and d.get("video_url"):
        return "done", d["video_url"]
    if d.get("status") == "failed":
        return "failed", d.get("error_message")
    return "running", None


def _run_state(ans: dict[str, Any]) -> tuple[str, Any]:
    run = (ans.get("data") or {}).get("run") or {}
    st = run.get("status")
    if st in ("queued", "running"):
        return "running", None
    urls = [o["url"] for o in run.get("outputs") or [] if isinstance(o, dict) and o.get("url")]
    if st == "done" and urls:
        return "done", urls
    return "failed", run.get("error") or "The picture could not be made. Petiht returns the credits."
