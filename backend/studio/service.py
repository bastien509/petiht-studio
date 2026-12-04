"""Studio: the one object server.py and mcp_server.py both use."""
from __future__ import annotations

import base64
import binascii
import logging
from pathlib import Path
from typing import Any, Callable

from . import pricing, telenovela
from .account import Account
from .archive import Archives
from .brandkit import BrandKit
from .content import Plans
from .creations import Creations
from .drafts import Drafts
from .gateway import Gateway
from .jobs import JobManager
from .media import Media
from .petiht import PetihtClient, PetihtError, is_bridge, sniff_image
from .portal import Portal
from .room import Rooms
from .router import route
from .schedules import Schedules
from .store import MAX_PHOTO, DataStore

log = logging.getLogger("petiht-studio")


class Studio:
    def __init__(self, data_dir: Path, *, owner: str = "server", poll_scale: float = 1.0, max_polls: int = 120, workers: int = 2,
                 gateway: Gateway | None = None, open_url: Callable[[str], bool] | None = None) -> None:
        self.store = DataStore(data_dir)
        self.gateway = gateway or Gateway()
        self.account = Account(self.store, self.client)
        # Buy AI credits, Get Pro, Add money (spec petiht-portal); open_url is injected by tests.
        self.portal = Portal(self.store, self.client, open_url)
        self.brandkit = BrandKit(self.store)
        self.creations = Creations(self.store, self.client)
        self.media = Media(self.store, self.creations, self.client)
        self.creations.on_delete_local = self.media.forget
        self.jobs = JobManager(self.store, self.client, self.creations, self.brandkit, owner=owner,
                               poll_scale=poll_scale, max_polls=max_polls, workers=workers, on_error=self.on_error)
        self.drafts = Drafts(self.store, self.creations, self.client)
        self.plans = Plans(self.store, self.client, self.jobs, self.drafts, self.brandkit)
        self.schedules = Schedules(self.store, self.client, self.jobs, self.drafts, self.brandkit)
        self.archives = Archives(self.store, self.client, self.jobs, self.creations)
        self.rooms = Rooms(self.store, self.client, self.jobs)

    def close(self) -> None:
        self.jobs.close()

    def list_drafts(self) -> dict[str, Any]:
        """Drafts, after turning finished plan items and schedule runs into drafts."""
        self.plans.sync_all()
        for sid in self.schedules._ids():
            try:
                self.schedules.sync(sid)
            except PetihtError:
                pass
        return {"drafts": self.drafts.list()}

    # -- Petiht client ------------------------------------------------------
    def client(self, signed: bool = True, token: str | None = None) -> PetihtClient:
        """A Petiht client. ``token`` overrides the stored one (a new account waiting for its activation code)."""
        c = self.store.credentials()
        s = self.store.settings()
        bridge = is_bridge(s["baseUrl"])
        if not bridge and (not c.get("apiKey") or not c.get("apiSecret")):
            raise PetihtError("NOT_CONFIGURED", "Add the Petiht API key and secret in Settings.")
        if signed and not c.get("token"):
            raise PetihtError("NOT_SIGNED_IN", "Sign in to Petiht in Settings.")
        # Through the bridge no key is sent, even if one is stored (petiht.com signs).
        key, secret = ("", "") if bridge else (c["apiKey"], c["apiSecret"])
        return PetihtClient(s["baseUrl"], key, secret, token if token is not None else (c.get("token") if signed else None),
                            lang=s["language"], media_hosts=s["mediaHosts"])

    def on_error(self, e: PetihtError) -> None:
        """Petiht says the token is no longer valid: forget it, so the page shows Sign in."""
        if e.code == "NOT_SIGNED_IN" and self.store.credentials().get("token"):
            self.store.update_credentials(token=None, username=None, userId=None)

    # -- small actions ----------------------------------------------------
    def credits(self) -> dict[str, Any]:
        d = self.client().get("wallet/balance").get("data") or {}

        def num(v: Any) -> float | None:
            try:
                return float(v)
            except (TypeError, ValueError):
                return None
        vc = num(d.get("video_credits"))
        # ai_gen_credits is the AI credit balance (wallet/controller.php; the same number as video_credits).
        agc = num(d.get("ai_gen_credits"))
        return {"credits": agc if agc is not None else vc, "videoCredits": vc, "username": self.store.credentials().get("username")}

    def route(self, text: Any) -> dict[str, Any]:
        if not isinstance(text, str):
            raise PetihtError("BAD_REQUEST", "'text' must be a string")
        return route(text)

    def quote(self, tool: str, options: dict[str, Any] | None = None, count: Any = 1) -> dict[str, Any]:
        if tool == "batch_restore":
            tool = "restore"
        q = pricing.quote(self.client(), tool, options or {})
        try:
            n = max(1, min(50, int(count)))
        except (TypeError, ValueError):
            n = 1
        q.pop("skill", None)
        q["count"] = n
        return q

    def add_photo(self, name: Any, data_b64: Any) -> dict[str, Any]:
        if not isinstance(data_b64, str):
            raise PetihtError("BAD_REQUEST", "'dataBase64' must be a string")
        if "," in data_b64[:100] and data_b64.startswith("data:"):
            data_b64 = data_b64.split(",", 1)[1]
        if len(data_b64) > (MAX_PHOTO * 4) // 3 + 8:
            raise PetihtError("BAD_IMAGE", "The photo is larger than 10 MB, Petiht's limit.")
        try:
            raw = base64.b64decode(data_b64, validate=True)
        except (binascii.Error, ValueError):
            raise PetihtError("BAD_IMAGE", "The photo could not be read.") from None
        return self.store.save_photo(name if isinstance(name, str) else "photo", raw)

    def save_brandkit(self, body: dict[str, Any]) -> dict[str, Any]:
        logo = None
        if body.get("logoPhotoId"):
            meta, raw = self.store.photo(body["logoPhotoId"])
            logo = (meta["type"], raw)
        kit = self.brandkit.save(body, logo)
        return {"brandkit": kit, "suffix": self.brandkit.suffix()}

    def skills(self) -> dict[str, Any]:
        d = self.client().get("ai/skills/catalog").get("data") or {}
        supported = ("image", "text", "choice", "date")
        skills = [
            s for s in d.get("skills") or []
            if isinstance(s, dict) and all(isinstance(i, dict) and i.get("type") in supported for i in s.get("inputs") or [])
        ]
        return {"skills": skills, "balance": d.get("balance")}

    # telenovela passthroughs (validated in telenovela.py)
    def tn(self, action: str, body: dict[str, Any]) -> dict[str, Any]:
        c = self.client()
        if action == "config":
            return telenovela.config(c)
        if action == "series":
            return {"series": telenovela.series_list(c)}
        if action == "series-get":
            return telenovela.series_get(c, body.get("id"))
        if action == "series-save":
            return {"series": telenovela.series_save(c, body)}
        if action == "series-delete":
            return telenovela.series_delete(c, body.get("id"))
        if action == "character-delete":
            return telenovela.character_delete(c, body.get("id"))
        if action == "character-save":
            return {"character": telenovela.character_save(c, body)}
        if action == "episode-new":
            return {"episode": telenovela.episode_new(c, body.get("seriesId"))}
        if action == "episode-save":
            return {"episode": telenovela.episode_save(c, body)}
        raise PetihtError("NOT_FOUND", "not found")

    @staticmethod
    def media_type(path: Path) -> str:
        head = path.open("rb").read(32)
        kind = sniff_image(head)
        if kind:
            return {"jpg": "image/jpeg", "png": "image/png", "gif": "image/gif", "webp": "image/webp"}[kind]
        if head[4:8] == b"ftyp":
            return "video/quicktime" if head[8:10] == b"qt" else "video/mp4"
        if head[:4] == b"\x1a\x45\xdf\xa3":
            return "video/webm"
        return "application/octet-stream"
