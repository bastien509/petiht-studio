"""Content Crew plans (content-crew CC1, CC2, CC3.1; rules 9 and 10).

A plan is a list of items (photo or video) with captions and days. Its price is the sum
of Petiht's prices for its items, shown as one total. Make all needs that exact total
(`confirm_total`): the backend re-reads every price first and starts nothing if the sum
moved. Each item then runs as a normal job (its own price re-check, never retried). When
an item's job ends, sync() turns its creation into a post draft.

Both the backend and the MCP server (agents) work on plans, so every change happens under
a per-plan file lock.
"""
from __future__ import annotations

import re
from typing import Any

from . import planner, pricing
from .brandkit import BrandKit
from .creations import now_iso
from .drafts import Drafts, join_captions
from .jobs import JobManager
from .petiht import PetihtClient, PetihtError
from .store import ID_RE, DataStore, new_id

TOOLS = {"photo": "image", "video": "video"}
FINAL = ("done", "failed")


def _text(v: Any, n: int) -> str:
    return re.sub(r"\s+", " ", v if isinstance(v, str) else "").strip()[:n]


def clean_item(raw: Any) -> dict[str, Any]:
    if not isinstance(raw, dict):
        raise PetihtError("BAD_REQUEST", "Each item must be an object.")
    tool = raw.get("tool")
    if tool not in TOOLS:
        raise PetihtError("BAD_REQUEST", "An item is a photo or a video.")
    prompt = _text(raw.get("prompt"), 1500)
    if not prompt:
        raise PetihtError("BAD_REQUEST", "Every item needs a prompt.")
    day = raw.get("day") if raw.get("day") in planner.DAYS else "mon"
    item: dict[str, Any] = {"tool": tool, "prompt": prompt, "captionHt": _text(raw.get("captionHt"), 400),
                            "caption": _text(raw.get("caption"), 400), "day": day}
    if tool == "video":
        d, r = pricing.video_options({"duration": raw.get("duration", 10), "resolution": raw.get("resolution", "360p")})
        a = raw.get("aspect", "9:16")
        if a not in pricing.ASPECTS_VIDEO:
            raise PetihtError("BAD_REQUEST", "A video is 9:16, 16:9 or 1:1.")
        item.update(duration=d, resolution=r, aspect=a)
    else:
        a = raw.get("aspect", "1:1")
        tier = raw.get("tier", "standard")
        if a not in pricing.ASPECTS_IMAGE or tier not in pricing.IMAGE_TIERS:
            raise PetihtError("BAD_REQUEST", "A photo is 1:1, 3:4, 4:3, 9:16 or 16:9, standard or high quality.")
        item.update(aspect=a, tier=tier)
    return item


def _price_args(item: dict[str, Any]) -> tuple[str, dict[str, Any]]:
    if item["tool"] == "video":
        return "video", {"duration": item["duration"], "resolution": item["resolution"]}
    return "image", {"tier": item["tier"]}


class Plans:
    def __init__(self, store: DataStore, client, jobs: JobManager, drafts: Drafts, brandkit: BrandKit) -> None:
        self.store = store
        self._client = client
        self.jobs = jobs
        self.drafts = drafts
        self.brandkit = brandkit
        self.dir = store.root / "plans"
        self.dir.mkdir(parents=True, exist_ok=True)

    # -- storage ----------------------------------------------------------------
    def _path(self, pid: str):
        if not isinstance(pid, str) or not ID_RE.match(pid) or not pid.startswith("pl-"):
            raise PetihtError("NOT_FOUND", "That plan is not here.")
        return self.dir / f"{pid}.json"

    def _read(self, pid: str) -> dict[str, Any]:
        p = self.store.read_json(self._path(pid), None)
        if not p:
            raise PetihtError("NOT_FOUND", "That plan is not here.")
        return p

    def _write(self, p: dict[str, Any]) -> None:
        p["updatedAt"] = now_iso()
        self.store.write_json(self._path(p["id"]), p)

    # -- create / edit ----------------------------------------------------------
    def create(self, *, request: Any = None, items: Any = None, title: Any = None, source: str = "page") -> dict[str, Any]:
        lang = self.store.settings()["language"]
        if items is not None:
            if not isinstance(items, list) or not 1 <= len(items) <= planner.MAX_ITEMS:
                raise PetihtError("BAD_REQUEST", f"A plan has 1 to {planner.MAX_ITEMS} items.")
            clean = [clean_item(i) for i in items]
            built = {"title": _text(title, 120) or "Week plan", "request": _text(request, 600), "items": clean}
        else:
            if not isinstance(request, str) or not request.strip():
                raise PetihtError("BAD_REQUEST", "Say what to plan, like: 3 photos and 2 short videos for my shop.")
            built = planner.build(request, self.brandkit.get(), lang)
            built["items"] = [clean_item(i) for i in built["items"]]
            if title:
                built["title"] = _text(title, 120)
        plan = {"id": new_id("pl"), "title": built["title"], "request": built["request"], "source": source,
                "createdAt": now_iso(), "status": "planned", "confirmedTotal": None,
                "items": [{**i, "n": n, "status": "planned", "jobId": None, "draftId": None, "error": None}
                          for n, i in enumerate(built["items"])]}
        self._write(plan)
        return plan

    def list(self) -> list[dict[str, Any]]:
        out = []
        for p in self.dir.glob("pl-*.json"):
            plan = self.store.read_json(p, None)
            if isinstance(plan, dict) and plan.get("id") == p.stem:
                out.append({k: plan.get(k) for k in ("id", "title", "status", "createdAt", "source")} | {"count": len(plan.get("items") or [])})
        out.sort(key=lambda p: p.get("createdAt", ""), reverse=True)
        return out

    def get(self, pid: str) -> dict[str, Any]:
        return self.sync(pid)

    def _item(self, plan: dict[str, Any], n: Any) -> dict[str, Any]:
        it = next((i for i in plan["items"] if str(i["n"]) == str(n)), None)
        if it is None:
            raise PetihtError("NOT_FOUND", "That item is not in the plan.")
        return it

    def update_item(self, pid: str, n: Any, fields: dict[str, Any]) -> dict[str, Any]:
        with self.store.lock(self._path(pid)):
            plan = self._read(pid)
            it = self._item(plan, n)
            if it["status"] != "planned":
                raise PetihtError("BAD_REQUEST", "This item is already being made.")
            merged = clean_item({**{k: it[k] for k in it if k not in ("n", "status", "jobId", "draftId", "error")}, **fields})
            it.update(merged)
            self._write(plan)
            return plan

    def remove_item(self, pid: str, n: Any) -> dict[str, Any]:
        with self.store.lock(self._path(pid)):
            plan = self._read(pid)
            it = self._item(plan, n)
            if it["status"] != "planned":
                raise PetihtError("BAD_REQUEST", "This item is already being made.")
            plan["items"] = [i for i in plan["items"] if i is not it]
            if not plan["items"]:
                raise PetihtError("BAD_REQUEST", "A plan keeps at least one item.")
            self._write(plan)
            return plan

    # -- prices -----------------------------------------------------------------
    def quote(self, pid: str) -> dict[str, Any]:
        plan = self._read(pid)
        return self._quote(plan, self._client())

    def _quote(self, plan: dict[str, Any], client: PetihtClient) -> dict[str, Any]:
        memo: dict[str, dict[str, Any]] = {}
        rows = []
        for it in plan["items"]:
            if it["status"] != "planned":
                continue
            tool, opts = _price_args(it)
            key = f"{tool}:{sorted(opts.items())}"
            if key not in memo:
                memo[key] = pricing.quote(client, tool, opts)
            q = memo[key]
            rows.append({"n": it["n"], "tool": it["tool"], "credits": q["credits"], "usd": q.get("usd"), "source": q["source"]})
        total = round(sum(r["credits"] for r in rows), 2)
        return {"planId": plan["id"], "items": rows, "count": len(rows), "total": total,
                "label": f"Sum of Petiht's prices for {len(rows)} items"}

    # -- make all ---------------------------------------------------------------
    def make(self, pid: str, confirm_total: Any) -> dict[str, Any]:
        client = self._client()
        with self.store.lock(self._path(pid)):
            plan = self._read(pid)
            q = self._quote(plan, client)
            if q["count"] == 0:
                raise PetihtError("BAD_REQUEST", "Every item of this plan is already being made.")
            try:
                confirmed = float(confirm_total) if confirm_total is not None and not isinstance(confirm_total, bool) else None
            except (TypeError, ValueError):
                confirmed = None
            if confirmed is None:
                raise PetihtError("CONFIRM_TOTAL_REQUIRED",
                                  f"Petiht's prices for these {q['count']} items add up to {q['total']:g} credits. Confirm this total to start.",
                                  extra={"total": q["total"], "count": q["count"]})
            if not pricing.same_price(q["total"], confirmed):
                raise PetihtError("PRICE_CHANGED",
                                  f"Petiht's prices now add up to {q['total']:g} credits (you confirmed {confirmed:g}). Nothing was started.",
                                  extra={"total": q["total"], "confirmed": confirmed, "count": q["count"]})
            prices = {r["n"]: r["credits"] for r in q["items"]}
            plan["confirmedTotal"] = q["total"]
            plan["status"] = "making"
            for it in plan["items"]:
                if it["status"] != "planned":
                    continue
                spec = {"prompt": it["prompt"], "planId": plan["id"], "planItem": it["n"],
                        "title": f"{plan['title']} · {it['tool']} {it['n'] + 1}"}
                if it["tool"] == "video":
                    spec.update(duration=it["duration"], resolution=it["resolution"], aspect=it["aspect"])
                else:
                    spec.update(aspect=it["aspect"], tier=it["tier"])
                try:
                    job = self.jobs.start(TOOLS[it["tool"]], spec, prices[it["n"]])
                    it.update(status="making", jobId=job["id"], error=None, price=prices[it["n"]])
                except PetihtError as e:
                    it.update(status="failed", error=e.to_dict())
            self._write(plan)
            return plan

    # -- jobs → drafts ------------------------------------------------------------
    def sync(self, pid: str) -> dict[str, Any]:
        plan = self._read(pid)
        if not any(i["status"] == "making" for i in plan["items"]):
            return plan
        with self.store.lock(self._path(pid)):
            plan = self._read(pid)
            for it in plan["items"]:
                if it["status"] != "making" or not it.get("jobId"):
                    continue
                try:
                    job = self.jobs.get(it["jobId"])
                except PetihtError:
                    it.update(status="failed", error={"code": "NOT_FOUND", "message": "The job is gone."})
                    continue
                if job["active"]:
                    continue
                if job["state"] == "done" and job.get("creationIds"):
                    d = self.drafts.create(job["creationIds"][0], join_captions(it.get("captionHt", ""), it.get("caption", "")),
                                           {"type": "plan", "id": plan["id"], "item": it["n"]})
                    it.update(status="done", draftId=d["id"], creationId=job["creationIds"][0])
                else:
                    it.update(status="failed", error=job.get("error") or {"code": "ERROR", "message": "Not made."})
            if all(i["status"] in FINAL for i in plan["items"]):
                plan["status"] = "done"
            self._write(plan)
            return plan

    def sync_all(self) -> None:
        for p in self.dir.glob("pl-*.json"):
            try:
                self.sync(p.stem)
            except PetihtError:
                pass
