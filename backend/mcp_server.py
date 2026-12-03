"""Petiht Studio MCP server: Petiht tools for Kiro Crew agents (R11).

Declared in app.json ``mcpServers`` as ``python backend/mcp_server.py``; Kiro Crew runs
it with its own interpreter, from the app's install folder. Protocol: JSON-RPC 2.0, one
message per line on stdin/stdout (MCP stdio transport). Logs go to stderr only.

It uses the same ``studio`` package and the same data folder as the dashboard backend,
so the page's gallery shows what agents make. It does not go through the backend's HTTP
routes: those accept only gateway-signed requests (hard rule 7), and this process has no
gateway secret. Where Kiro Crew's sandbox hides the masked ``credentials/`` folder from
agent processes, the tools say so and point to the dashboard.

Paid tools (``petiht_restore_photo``, ``petiht_make_video``) never spend credits unless
``confirm_price`` equals the price Petiht returns at that moment. Without it they only
report Petiht's price.
"""
from __future__ import annotations

import json
import logging
import os
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))

from studio.petiht import PetihtError  # noqa: E402
from studio.service import Studio  # noqa: E402

VERSION = "0.1.0"
PROTOCOL = "2024-11-05"
MAX_PHOTO = 10 * 1024 * 1024
log = logging.getLogger("petiht-studio.mcp")

NOT_REACHABLE = (
    "Petiht Studio is not set up, or its saved Petiht keys are not readable from this agent. "
    "Open Petiht Studio in the Kiro Crew dashboard, Settings, to add the API key and secret and sign in."
)

CONFIRM_DOC = (
    "Paid: Petiht charges credits. Call first WITHOUT confirm_price: nothing is spent and the answer gives "
    "Petiht's price. Tell the user the price and ask. Only if they agree, call again with the same arguments "
    "and confirm_price set to exactly that price. If Petiht's price changed, nothing is spent and the new price "
    "is returned. Never guess a price."
)

TOOLS = [
    {
        "name": "petiht_credits",
        "description": "The signed-in Petiht account's video credits balance and username.",
        "inputSchema": {"type": "object", "properties": {}, "additionalProperties": False},
    },
    {
        "name": "petiht_restore_photo",
        "description": "Restore an old or damaged photo with Petiht (like the Restore tool). " + CONFIRM_DOC
        + " Returns a job_id; follow it with petiht_job_status.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "photo_path": {"type": "string", "description": "Path of a JPG, PNG, GIF or WebP photo on this computer, at most 10 MB."},
                "prompt": {"type": "string", "description": "Optional extra request, 50 words at most (Brand kit included)."},
                "aspect_ratio": {"type": "string", "enum": ["3:4", "4:3"], "description": "3:4 portrait (default) or 4:3 landscape."},
                "use_brand_kit": {"type": "boolean", "description": "Add the saved Brand kit text to the request."},
                "confirm_price": {"type": "number", "description": "The price in credits Petiht returned, after the user agreed."},
            },
            "required": ["photo_path"],
            "additionalProperties": False,
        },
    },
    {
        "name": "petiht_make_video",
        "description": "Make a short Kreyòl video with Petiht (Video kreyol), from a prompt and an optional photo. "
        + CONFIRM_DOC + " Returns a job_id; follow it with petiht_job_status.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "prompt": {"type": "string", "description": "What happens in the video."},
                "photo_path": {"type": "string", "description": "Optional JPG, PNG or WebP photo to animate."},
                "duration": {"type": "integer", "enum": [5, 8, 10, 15], "description": "Seconds. Default 10."},
                "aspect_ratio": {"type": "string", "enum": ["9:16", "16:9", "1:1"], "description": "Default 9:16."},
                "resolution": {"type": "string", "enum": ["360p", "720p", "1080p"], "description": "Default 360p."},
                "use_brand_kit": {"type": "boolean", "description": "Add the saved Brand kit text to the prompt."},
                "confirm_price": {"type": "number", "description": "The price in credits Petiht returned, after the user agreed."},
            },
            "required": ["prompt"],
            "additionalProperties": False,
        },
    },
    {
        "name": "petiht_job_status",
        "description": "State of a Petiht Studio job (queued, uploading, generating, polling, downloading, done, failed, unknown), "
        "and the local files when it is done.",
        "inputSchema": {"type": "object", "properties": {"job_id": {"type": "string"}}, "required": ["job_id"], "additionalProperties": False},
    },
    {
        "name": "petiht_list_creations",
        "description": "The user's creations, newest first: local copies plus the Petiht gallery.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "filter": {"type": "string", "enum": ["all", "photos", "videos", "episodes"]},
                "limit": {"type": "integer", "minimum": 1, "maximum": 100},
            },
            "additionalProperties": False,
        },
    },
    {
        "name": "petiht_plan_content",
        "description": "Free. Make a content plan (photos and short Kreyòl videos for a shop or a creator) and get Petiht's price "
        "for each item and the TOTAL. Either pass `request` (e.g. '3 photos and 2 short videos for Boutik Lakay'; the plan is "
        "built without AI from the Brand kit) or write the items yourself in `items`. Nothing is made or spent. Show the user the "
        "items and the total, then use petiht_make_plan only after they say yes to that exact total.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "request": {"type": "string", "description": "What to plan, in Kreyòl, French or English."},
                "title": {"type": "string"},
                "items": {
                    "type": "array", "maxItems": 14,
                    "items": {
                        "type": "object",
                        "properties": {
                            "tool": {"type": "string", "enum": ["photo", "video"]},
                            "prompt": {"type": "string", "description": "What Petiht should make."},
                            "captionHt": {"type": "string", "description": "The post caption in Haitian Creole."},
                            "caption": {"type": "string", "description": "The caption in the user's language (optional)."},
                            "day": {"type": "string", "enum": ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]},
                            "duration": {"type": "integer", "enum": [5, 8, 10, 15], "description": "Videos only."},
                            "aspect": {"type": "string", "description": "Videos: 9:16, 16:9, 1:1. Photos: 1:1, 3:4, 4:3, 9:16, 16:9."},
                            "resolution": {"type": "string", "enum": ["360p", "720p", "1080p"], "description": "Videos only."},
                        },
                        "required": ["tool", "prompt"],
                    },
                },
            },
            "additionalProperties": False,
        },
    },
    {
        "name": "petiht_make_plan",
        "description": "Paid: start making every item of a plan. Needs `confirm_total` equal to the total Petiht's prices add up to "
        "right now (the sum petiht_plan_content showed). Without it, or if Petiht's prices changed, nothing is started and the "
        "current total is returned. Ask the user for one yes to that exact total first. Finished items become post drafts.",
        "inputSchema": {"type": "object", "properties": {"plan_id": {"type": "string"}, "confirm_total": {"type": "number"}},
                        "required": ["plan_id"], "additionalProperties": False},
    },
    {
        "name": "petiht_list_drafts",
        "description": "Free. Post drafts (finished photos and videos with their captions), with whether each was posted.",
        "inputSchema": {"type": "object", "properties": {}, "additionalProperties": False},
    },
    {
        "name": "petiht_post_draft",
        "description": "Post one draft to the user's Petiht feed (public). NEVER call it with confirm_post unless the user saw this "
        "draft's media and caption and said yes to posting it. Without confirm_post it returns the preview (file, caption, privacy) "
        "and posts nothing. With confirm_post true, pass the draft's exact `caption`, so the user sees it in Kiro Crew's approval prompt.",
        "inputSchema": {"type": "object", "properties": {"draft_id": {"type": "string"}, "confirm_post": {"type": "boolean"},
                                                          "caption": {"type": "string"}},
                        "required": ["draft_id"], "additionalProperties": False},
    },
    {
        "name": "petiht_room_list",
        "description": "Free. The Writers' Rooms (one telenovela season each) in Petiht Studio.",
        "inputSchema": {"type": "object", "properties": {}, "additionalProperties": False},
    },
    {
        "name": "petiht_room_get",
        "description": "Free. One Writers' Room: the series bible (logline, setting, rules, characters with @Tags), the 10 episode "
        "outlines (title, arc, idea, scene, dialogue lines, status), the episode length and Petiht's spoken-word budget for it.",
        "inputSchema": {"type": "object", "properties": {"room_id": {"type": "string"}}, "required": ["room_id"], "additionalProperties": False},
    },
    {
        "name": "petiht_room_save_bible",
        "description": "Free. Change the series bible: title, logline, setting, rules (plain sentences), characters "
        "[{name, tag (@Name, as in the Petiht cast), description, voice, personality, leavesAfter (last episode, optional)}]. "
        "Only the fields you send change.",
        "inputSchema": {"type": "object", "properties": {
            "room_id": {"type": "string"}, "title": {"type": "string"}, "logline": {"type": "string"}, "setting": {"type": "string"},
            "rules": {"type": "array", "items": {"type": "string"}, "maxItems": 20},
            "characters": {"type": "array", "maxItems": 8, "items": {"type": "object"}}},
            "required": ["room_id"], "additionalProperties": False},
    },
    {
        "name": "petiht_room_save_outlines",
        "description": "Free. Change episode outlines: [{n (1-10), title, arc, idea (Haitian Creole, 1-4 @Tags), scene, "
        "lines: [{tag, line}]}]. Only the fields you send change. A new idea clears that episode's script.",
        "inputSchema": {"type": "object", "properties": {"room_id": {"type": "string"},
                                                          "outlines": {"type": "array", "minItems": 1, "maxItems": 10, "items": {"type": "object"}}},
                        "required": ["room_id", "outlines"], "additionalProperties": False},
    },
    {
        "name": "petiht_room_check",
        "description": "Free. The continuity check: unknown @Tags, characters missing from the Petiht cast, more than 4 characters, "
        "a speaker not in the episode, dialogue over Petiht's word budget, a character after their last episode, a character "
        "who never appears, repeated titles.",
        "inputSchema": {"type": "object", "properties": {"room_id": {"type": "string"}}, "required": ["room_id"], "additionalProperties": False},
    },
    {
        "name": "petiht_room_write",
        "description": "Free (Petiht's episode-write, no credits). Writes the scene and dialogue of the chosen episodes (all when "
        "`episodes` is left out) from their ideas, one after the other, in the background; read the result with petiht_room_get. "
        "It never makes a video: making the season costs credits and is done in Petiht Studio's page with one confirmed total.",
        "inputSchema": {"type": "object", "properties": {"room_id": {"type": "string"},
                                                          "episodes": {"type": "array", "items": {"type": "integer", "minimum": 1, "maximum": 10}}},
                        "required": ["room_id"], "additionalProperties": False},
    },
    {
        "name": "petiht_run_due_schedules",
        "description": "Petiht Studio's Kiro Crew cron calls this every 15 minutes. It runs only the schedules the user made in "
        "Petiht Studio (each one with a price the user confirmed and caps per run and per week), only when their time came, "
        "and stops a run that Petiht's fresh price would take above a cap, spending nothing. With start false it only "
        "finishes runs already being made. Returns the notes to send to the user and how many runs are still being made.",
        "inputSchema": {"type": "object", "properties": {"start": {"type": "boolean"}}, "additionalProperties": False},
    },
    {
        "name": "petiht_schedule_notes_sent",
        "description": "Free. Marks schedule notes (from petiht_run_due_schedules) as delivered, so they are not sent twice.",
        "inputSchema": {"type": "object", "properties": {"run_ids": {"type": "array", "items": {"type": "string"}, "maxItems": 200}},
                        "required": ["run_ids"], "additionalProperties": False},
    },
]


def data_dir() -> Path:
    override = os.environ.get("PETIHT_STUDIO_DATA")
    return Path(override) if override else Path(__file__).resolve().parent.parent / "data"


class Tools:
    def __init__(self, studio: Studio) -> None:
        self.st = studio

    def _photo(self, path_value: Any) -> str:
        if not isinstance(path_value, str) or not path_value.strip():
            raise PetihtError("BAD_REQUEST", "photo_path must be a file path.")
        p = Path(path_value.strip()).expanduser()
        if not p.is_file():
            raise PetihtError("BAD_REQUEST", f"There is no file at {p}.")
        if p.stat().st_size > MAX_PHOTO:
            raise PetihtError("BAD_IMAGE", "The photo is larger than 10 MB, Petiht's limit.")
        return self.st.store.save_photo(p.name, p.read_bytes())["photoId"]

    def _check_photo(self, path_value: Any) -> None:
        from studio.petiht import sniff_image

        if not isinstance(path_value, str) or not path_value.strip():
            raise PetihtError("BAD_REQUEST", "photo_path must be a file path.")
        p = Path(path_value.strip()).expanduser()
        if not p.is_file():
            raise PetihtError("BAD_REQUEST", f"There is no file at {p}.")
        if p.stat().st_size > MAX_PHOTO:
            raise PetihtError("BAD_IMAGE", "The photo is larger than 10 MB, Petiht's limit.")
        with open(p, "rb") as f:
            if not sniff_image(f.read(16)):
                raise PetihtError("BAD_IMAGE", "This file is not a JPG, PNG, GIF or WebP photo.")

    def _quote_only(self, tool: str, options: dict[str, Any], label: str) -> dict[str, Any]:
        q = self.st.quote(tool, options)
        usd = f" (${q['usd']:.2f})" if q.get("usd") is not None else ""
        return {
            "started": False,
            "price_credits": q["credits"],
            "price_usd": q.get("usd"),
            "price_source": f"Petiht {q['source']}",
            "message": f"Petiht's price for {label} is {q['credits']:g} credits{usd}. Nothing was spent.",
            "how_to_confirm": f"Ask the user. If they agree, call again with the same arguments and confirm_price={q['credits']:g}.",
        }

    def petiht_credits(self, a: dict[str, Any]) -> dict[str, Any]:
        return self.st.credits()

    def petiht_restore_photo(self, a: dict[str, Any]) -> dict[str, Any]:
        if a.get("confirm_price") is None:
            self._check_photo(a.get("photo_path"))
            return self._quote_only("restore", {}, "this photo restoration")
        pid = self._photo(a.get("photo_path"))
        spec = {"photoId": pid, "prompt": a.get("prompt") or "", "aspect": a.get("aspect_ratio") or "3:4",
                "useBrandKit": a.get("use_brand_kit") is True}
        job = self.st.jobs.start("restore", spec, a.get("confirm_price"))
        return {"started": True, "job_id": job["id"], "price_credits": job["price"]["credits"],
                "message": "Petiht is restoring the photo. Check it with petiht_job_status."}

    def petiht_make_video(self, a: dict[str, Any]) -> dict[str, Any]:
        opts = {"duration": a.get("duration", 10), "resolution": a.get("resolution", "360p")}
        if a.get("confirm_price") is None:
            if a.get("photo_path"):
                self._check_photo(a.get("photo_path"))
            return self._quote_only("video", opts, f"a {opts['duration']} s {opts['resolution']} video")
        pid = self._photo(a["photo_path"]) if a.get("photo_path") else None
        spec = {"photoId": pid, "prompt": a.get("prompt") or "", "aspect": a.get("aspect_ratio") or "9:16",
                "useBrandKit": a.get("use_brand_kit") is True, **opts}
        job = self.st.jobs.start("video", spec, a.get("confirm_price"))
        return {"started": True, "job_id": job["id"], "price_credits": job["price"]["credits"],
                "message": "Petiht is making the video. Check it with petiht_job_status."}

    def petiht_job_status(self, a: dict[str, Any]) -> dict[str, Any]:
        job = self.st.jobs.get(str(a.get("job_id") or ""))
        files = []
        for cid in job.get("creationIds") or []:
            try:
                files.append(str(self.st.creations.file_path(cid)))
            except PetihtError:
                pass
        out = {k: job.get(k) for k in ("id", "tool", "state", "step", "price", "error", "batch", "createdAt", "updatedAt")}
        out["files"] = files
        return out

    def petiht_list_creations(self, a: dict[str, Any]) -> dict[str, Any]:
        limit = a.get("limit", 20)
        limit = limit if isinstance(limit, int) and 1 <= limit <= 100 else 20
        data = self.st.creations.list(a.get("filter") or "all")
        items = []
        for i in data["items"][:limit]:
            path = None
            if i["origin"] == "local" and i["hasLocal"]:
                try:
                    path = str(self.st.creations.file_path(i["id"]))
                except PetihtError:
                    path = None
            items.append({"id": i["id"], "kind": i["kind"], "title": i["title"], "createdAt": i["createdAt"],
                          "file": path, "petiht_url": i["remoteUrl"], "origin": i["origin"]})
        return {"items": items, "petiht_gallery_error": data["remoteError"]}


    # -- Content Crew (rules 9, 10) ------------------------------------------------
    def _plan_view(self, plan: dict[str, Any], q: dict[str, Any] | None = None) -> dict[str, Any]:
        prices = {r["n"]: r["credits"] for r in (q or {}).get("items", [])}
        return {
            "plan_id": plan["id"], "title": plan["title"], "status": plan["status"],
            "items": [{"n": i["n"], "tool": i["tool"], "day": i["day"], "prompt": i["prompt"], "captionHt": i.get("captionHt", ""),
                       "caption": i.get("caption", ""), "status": i["status"], "price_credits": prices.get(i["n"]),
                       "draft_id": i.get("draftId")} for i in plan["items"]],
            **({"total_credits": q["total"], "total_label": q["label"]} if q else {}),
        }

    def petiht_plan_content(self, a: dict[str, Any]) -> dict[str, Any]:
        plan = self.st.plans.create(request=a.get("request"), items=a.get("items"), title=a.get("title"), source="mcp")
        q = self.st.plans.quote(plan["id"])
        out = self._plan_view(plan, q)
        out["how_to_confirm"] = (f"Show the user the {q['count']} items and the total ({q['total']:g} credits, {q['label'].lower()}). "
                                 f"If they say yes to that total, call petiht_make_plan with plan_id and confirm_total={q['total']:g}.")
        return out

    def petiht_make_plan(self, a: dict[str, Any]) -> dict[str, Any]:
        plan = self.st.plans.make(str(a.get("plan_id") or ""), a.get("confirm_total"))
        out = self._plan_view(plan)
        out["message"] = "Petiht is making the items. Each finished one becomes a post draft (petiht_list_drafts)."
        return out

    def petiht_list_drafts(self, a: dict[str, Any]) -> dict[str, Any]:
        self.st.plans.sync_all()
        out = []
        for d in self.st.drafts.list():
            try:
                f = str(self.st.creations.file_path(d["creationId"]))
            except PetihtError:
                f = None
            out.append({"draft_id": d["id"], "kind": d["kind"], "caption": d["caption"], "status": d["status"], "file": f,
                        "privacy": d["privacy"], "post_url": d.get("postUrl"), "previewed_in_page": d["previewed"]})
        return {"drafts": out}

    def petiht_post_draft(self, a: dict[str, Any]) -> dict[str, Any]:
        did = str(a.get("draft_id") or "")
        d = self.st.drafts.get(did)
        if a.get("confirm_post") is not True:
            try:
                f = str(self.st.creations.file_path(d["creationId"]))
            except PetihtError:
                f = None
            return {"posted": False, "preview": {"file": f, "kind": d["kind"], "caption": d["caption"], "privacy": "public on Petiht"},
                    "how_to_post": "Show the user this file and caption. Only if they say yes, call again with confirm_post true "
                                   "and caption set to exactly this caption."}
        caption = a.get("caption") if isinstance(a.get("caption"), str) else None
        out = self.st.drafts.post(did, confirm=True, via="mcp", caption_echo=caption)
        return {"posted": True, "post_url": out.get("postUrl"), "draft_id": did}

    # -- Scheduled drops (rule 11) -------------------------------------------------
    def petiht_run_due_schedules(self, a: dict[str, Any]) -> dict[str, Any]:
        start = a.get("start", True) is not False
        out = self.st.schedules.run_due(start=start, tick=start)
        self.st.plans.sync_all()
        return {"started": out["started"], "waiting": out["waiting"],
                "notes": [{"run_id": n["runId"], "title": n["title"], "text": n["text"]} for n in out["notes"]]}

    def petiht_schedule_notes_sent(self, a: dict[str, Any]) -> dict[str, Any]:
        return self.st.schedules.notes_sent(a.get("run_ids"))

    # -- Writers' Room (free tools; the paid season stays in the page) ---------------------
    def _room_view(self, r: dict[str, Any]) -> dict[str, Any]:
        budget = None
        try:
            budget = (self.st.tn("config", {}).get("max_speech_words_by_duration") or {}).get(str(r["duration"]))
        except PetihtError:
            pass
        return {"room_id": r["id"], "title": r["title"], "duration_seconds": r["duration"], "word_budget": budget,
                "bible": r["bible"], "season": r["season"]["status"],
                "outlines": [{k: o.get(k) for k in ("n", "title", "arc", "idea", "scene", "lines", "status", "error")} for o in r["outlines"]]}

    def petiht_room_list(self, a: dict[str, Any]) -> dict[str, Any]:
        return {"rooms": self.st.rooms.list()}

    def petiht_room_get(self, a: dict[str, Any]) -> dict[str, Any]:
        return self._room_view(self.st.rooms._read(str(a.get("room_id") or "")))

    def petiht_room_save_bible(self, a: dict[str, Any]) -> dict[str, Any]:
        fields = {k: a[k] for k in ("title", "logline", "setting", "rules", "characters") if k in a}
        return self._room_view(self.st.rooms.save_bible(str(a.get("room_id") or ""), fields))

    def petiht_room_save_outlines(self, a: dict[str, Any]) -> dict[str, Any]:
        return self._room_view(self.st.rooms.save_outlines(str(a.get("room_id") or ""), a.get("outlines")))

    def petiht_room_check(self, a: dict[str, Any]) -> dict[str, Any]:
        return self.st.rooms.check(str(a.get("room_id") or ""))

    def petiht_room_write(self, a: dict[str, Any]) -> dict[str, Any]:
        r = self.st.rooms.write(str(a.get("room_id") or ""), a.get("episodes"))
        out = self._room_view(r)
        out["message"] = "Petiht is writing the episodes, one after the other (free). Read them with petiht_room_get."
        return out


def handle(tools: Tools, msg: dict[str, Any]) -> dict[str, Any] | None:
    mid = msg.get("id")
    method = msg.get("method")
    params = msg.get("params") or {}
    if mid is None:
        return None  # a notification (notifications/initialized, cancelled, ...)
    if method == "initialize":
        return _ok(mid, {
            "protocolVersion": params.get("protocolVersion") or PROTOCOL,
            "capabilities": {"tools": {"listChanged": False}},
            "serverInfo": {"name": "petiht-studio", "version": VERSION},
            "instructions": "Petiht tools. Paid tools need confirm_price equal to the price Petiht returns; ask the user first.",
        })
    if method == "ping":
        return _ok(mid, {})
    if method == "tools/list":
        return _ok(mid, {"tools": TOOLS})
    if method == "tools/call":
        name = params.get("name")
        args = params.get("arguments") or {}
        if name not in {t["name"] for t in TOOLS} or not isinstance(args, dict):
            return _err(mid, -32602, f"unknown tool {name!r}")
        try:
            result = getattr(tools, name)(args)
            return _ok(mid, {"content": [{"type": "text", "text": json.dumps(result, ensure_ascii=False)}], "isError": False})
        except PetihtError as e:
            tools.st.on_error(e)
            body = e.to_dict()
            if e.code in ("NOT_CONFIGURED",):
                body["message"] = NOT_REACHABLE
            elif e.code == "NOT_SIGNED_IN":
                body["message"] = "Open Petiht Studio in the Kiro Crew dashboard and sign in with your Petiht account."
            if e.code == "CONFIRM_PRICE_REQUIRED":
                body["how_to_confirm"] = "Ask the user, then call again with confirm_price set to the price above."
            return _ok(mid, {"content": [{"type": "text", "text": json.dumps(body, ensure_ascii=False)}], "isError": True})
        except Exception:  # noqa: BLE001
            log.exception("tool %s failed", name)
            return _ok(mid, {"content": [{"type": "text", "text": json.dumps({"code": "INTERNAL", "message": "Petiht Studio had a problem."})}], "isError": True})
    return _err(mid, -32601, f"method not found: {method}")


def _ok(mid: Any, result: Any) -> dict[str, Any]:
    return {"jsonrpc": "2.0", "id": mid, "result": result}


def _err(mid: Any, code: int, message: str) -> dict[str, Any]:
    return {"jsonrpc": "2.0", "id": mid, "error": {"code": code, "message": message}}


def main() -> None:
    logging.basicConfig(level=logging.INFO, stream=sys.stderr, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    # MCP stdio is UTF-8. On Windows a piped stdin/stdout defaults to the locale code page
    # (cp1252), which sent "Kreyòl" as invalid UTF-8 (found by tools/smoke_run.py).
    for stream in (sys.stdin, sys.stdout):
        try:
            stream.reconfigure(encoding="utf-8", newline="\n")  # type: ignore[attr-defined]
        except (AttributeError, ValueError):
            pass
    scale = float(os.environ.get("PETIHT_STUDIO_POLL_SCALE", "1"))
    studio = Studio(data_dir(), owner="mcp", poll_scale=scale, workers=1)
    tools = Tools(studio)
    out = sys.stdout
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            msg = json.loads(line)
        except json.JSONDecodeError:
            out.write(json.dumps(_err(None, -32700, "parse error")) + "\n")
            out.flush()
            continue
        reply = handle(tools, msg) if isinstance(msg, dict) else _err(None, -32600, "invalid request")
        if reply is not None:
            out.write(json.dumps(reply, ensure_ascii=False) + "\n")
            out.flush()
    studio.close()


if __name__ == "__main__":
    main()
