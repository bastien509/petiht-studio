"""Post drafts: finished media + caption, posted to the Petiht feed only after the user saw it (rule 10).

States: draft → posting (saved BEFORE the call) → posted | failed (Petiht refused, nothing
posted, may be tried again) | check (the answer was lost: Petiht may have posted it; it is
never posted again by itself).

Posting uses Petiht's `ai/post-to-feed` with exactly the fields every Flutter caller sends
(`{type, url, prompt}`); Petiht posts it publicly (the endpoint has no privacy field) and
answers `data.post_id`. The link is `<site>/posts/<id>`.
"""
from __future__ import annotations

import re
import urllib.parse
from typing import Any, Callable

from .creations import Creations, now_iso
from .petiht import PetihtClient, PetihtError
from .store import ID_RE, DataStore, new_id

PRIVACY = "public"
CAPTION_MAX = 1000
VIA = ("page", "mcp", "auto")


def _clean(v: Any, n: int) -> str:
    s = v if isinstance(v, str) else ""
    s = re.sub(r"[\x00-\x08\x0b-\x1f\x7f]+", " ", s)
    return re.sub(r"[ \t]+", " ", s).strip()[:n]


def join_captions(caption_ht: str, caption: str) -> str:
    parts = [p for p in (_clean(caption_ht, 500), _clean(caption, 500)) if p]
    return "\n\n".join(dict.fromkeys(parts))


class Drafts:
    def __init__(self, store: DataStore, creations: Creations, client: Callable[[], PetihtClient]) -> None:
        self.store = store
        self.creations = creations
        self._client = client
        self.dir = store.root / "drafts"
        self.dir.mkdir(parents=True, exist_ok=True)

    def _path(self, did: str):
        if not isinstance(did, str) or not ID_RE.match(did) or not did.startswith("dr-"):
            raise PetihtError("NOT_FOUND", "That draft is not here.")
        return self.dir / f"{did}.json"

    def _read(self, did: str) -> dict[str, Any]:
        d = self.store.read_json(self._path(did), None)
        if not d:
            raise PetihtError("NOT_FOUND", "That draft is not here.")
        return d

    def _write(self, d: dict[str, Any]) -> None:
        d["updatedAt"] = now_iso()
        self.store.write_json(self._path(d["id"]), d)

    def create(self, creation_id: str, caption: str, source: dict[str, Any]) -> dict[str, Any]:
        meta = self.creations.get(creation_id)
        d = {
            "id": new_id("dr"), "creationId": creation_id, "kind": meta["kind"], "title": meta.get("title", ""),
            "caption": _clean(caption, CAPTION_MAX), "privacy": PRIVACY, "status": "draft", "previewedAt": None,
            "createdAt": now_iso(), "source": {k: v for k, v in source.items() if k in ("type", "id", "item", "run")},
            "postId": None, "postUrl": None, "error": None,
        }
        self._write(d)
        return self.public(d)

    def public(self, d: dict[str, Any]) -> dict[str, Any]:
        out = dict(d)
        out["previewed"] = bool(d.get("previewedAt"))
        try:
            meta = self.creations.get(d["creationId"])
            out["postable"] = bool(meta.get("remoteUrl"))
        except PetihtError:
            out["postable"] = False
        return out

    def list(self) -> list[dict[str, Any]]:
        out = []
        for p in self.dir.glob("dr-*.json"):
            d = self.store.read_json(p, None)
            if isinstance(d, dict) and d.get("id") == p.stem:
                out.append(self.public(d))
        out.sort(key=lambda d: d.get("createdAt", ""), reverse=True)
        return out

    def get(self, did: str) -> dict[str, Any]:
        return self.public(self._read(did))

    def edit(self, did: str, caption: Any) -> dict[str, Any]:
        with self.store.lock(self._path(did)):
            d = self._read(did)
            if d["status"] not in ("draft", "failed"):
                raise PetihtError("BAD_REQUEST", "This draft was already posted or is being posted.")
            d["caption"] = _clean(caption, CAPTION_MAX)
            d["previewedAt"] = None  # a changed caption must be seen again (CC3.5)
            self._write(d)
            return self.public(d)

    def preview(self, did: str) -> dict[str, Any]:
        """The page showed the draft (media, caption, privacy) to the user."""
        with self.store.lock(self._path(did)):
            d = self._read(did)
            d["previewedAt"] = now_iso()
            self._write(d)
            return self.public(d)

    def delete(self, did: str) -> dict[str, Any]:
        with self.store.lock(self._path(did)):
            d = self._read(did)
            if d["status"] == "posting":
                raise PetihtError("BAD_REQUEST", "This draft is being posted.")
            self._path(did).unlink(missing_ok=True)
            return {"id": did, "deleted": True}

    def post(self, did: str, *, confirm: Any, via: str, caption_echo: str | None = None) -> dict[str, Any]:
        """Post once, with the user's yes. via: page (previewed), mcp (caption echoed), auto (a schedule's auto-post)."""
        assert via in VIA
        if confirm is not True:
            raise PetihtError("CONFIRM_POST_REQUIRED", "Press Post to put this on your Petiht feed.")
        with self.store.lock(self._path(did)):
            d = self._read(did)
            if d["status"] == "posted":
                raise PetihtError("ALREADY_POSTED", "This draft is already on your Petiht feed.", extra={"postUrl": d.get("postUrl")})
            if d["status"] in ("posting", "check"):
                raise PetihtError("CHECK_PETIHT", "This draft may already be on Petiht. Check your Petiht profile before posting again.")
            if via == "page" and not d.get("previewedAt"):
                raise PetihtError("NOT_PREVIEWED", "Look at the preview first, then press Post.")
            if via == "mcp" and not d.get("previewedAt") and (caption_echo is None or caption_echo != d["caption"]):
                raise PetihtError("NOT_PREVIEWED", "Show the user this draft and its exact caption, then call again with confirm_post true and that caption.")
            meta = self.creations.get(d["creationId"])
            url = meta.get("remoteUrl")
            if not url:
                raise PetihtError("NOT_POSTABLE", "This creation is only on this computer, so Petiht cannot post it.")
            client = self._client()
            d.update(status="posting", postingAt=now_iso(), via=via, error=None)
            self._write(d)
            body = {"type": "video" if d["kind"] != "photo" else "image", "url": url, "prompt": d["caption"]}
            try:
                ans = client.post("ai/post-to-feed", body, timeout=150)
            except PetihtError as e:
                if e.code in ("PETIHT_TIMEOUT", "PETIHT_UNREACHABLE"):
                    d.update(status="check", error={"code": "CHECK_PETIHT", "message": "Petiht did not answer, so it may have posted this. Check your Petiht profile."})
                else:
                    d.update(status="failed", error=e.to_dict())
                self._write(d)
                raise
            pid = (ans.get("data") or {}).get("post_id")
            site = urllib.parse.urlsplit(client.base_url)
            d.update(status="posted", postedAt=now_iso(), postId=pid,
                     postUrl=f"{site.scheme}://{site.netloc}/posts/{pid}" if pid else None)
            self._write(d)
            return self.public(d)
