"""Petiht Studio backend: the HTTP side of the app inside Kiro Crew.

Standard library only. The gateway spawns this file (``backend.entryPoint``), binds it
to loopback, and reverse-proxies ``/apps/petiht-studio/api/*`` to it as ``/api/*``,
signing each request with the per-app secret in ``KIROCREW_PROXY_SECRET``. Every
route except ``/health`` checks that signature before doing any work (hard rule 7),
the same check Dokiman Desk uses.

Secrets: the Petiht API key, secret and token live in ``data/credentials/`` (masked by
``credentialMasks``). No route returns them, nothing here logs a request body, and
error text is scrubbed by the Petiht client.

Status codes: 401 is used only for a missing or bad gateway signature. App-level
refusals use other codes (a 401 can make the dashboard think its own session ended):
409 for "set up / sign in / confirm the price first", 402 for not enough credits,
502/504 when Petiht fails or does not answer.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import logging
import os
import re
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Callable

sys.path.insert(0, str(Path(__file__).resolve().parent))

from studio.media import MEDIA_ID, MediaPreparing  # noqa: E402
from studio.petiht import PetihtError  # noqa: E402
from studio.service import Studio  # noqa: E402

APP_NAME = "petiht-studio"
VERSION = "0.1.0"
MAX_JSON = 64 * 1024
MAX_PHOTO_BODY = 16 * 1024 * 1024  # a 10 MiB photo in base64 plus JSON
DRAIN_LIMIT = 20 * 1024 * 1024
logger = logging.getLogger(APP_NAME)

# ---------------------------------------------------------------------------
# Host bridge: the gateway's own proxy check, feature-detected (as in Dokiman Desk).
# Without the host module (tests, a standalone run) a local copy of the documented
# v1 check is used; it needs the same secret and fails closed without it.
# ---------------------------------------------------------------------------
HOST_GAPS: list[str] = []
try:
    from kiro_crew.apps.proxy_auth import (
        ProxyPrincipalReplayCache,
        verify_proxy_request,
        verify_proxy_request_v2,
    )

    _REPLAY_CACHE: Any = ProxyPrincipalReplayCache()
except Exception:  # noqa: BLE001
    HOST_GAPS.append("proxy_auth")
    _REPLAY_CACHE = None
    verify_proxy_request_v2 = None  # type: ignore[assignment]

    def verify_proxy_request(header_value: str, *, method: str, target: str, body: bytes, **_: Any) -> bool:  # type: ignore[misc]
        key = os.environ.get("KIROCREW_PROXY_SECRET", "")
        if not key or not header_value or ":" not in header_value:
            return False
        ts, _, sig = header_value.partition(":")
        if not (ts.isascii() and ts.isdigit()) or len(ts) > 12 or not sig or abs(time.time() - int(ts)) > 60:
            return False
        msg = f"{ts}:{method}:{target}:{hashlib.sha256(body or b'').hexdigest()}"
        expected = hmac.new(key.encode(), msg.encode(), hashlib.sha256).hexdigest()
        return hmac.compare_digest(expected.encode(), sig.encode("utf-8", "surrogatepass"))


def data_dir() -> Path:
    """The app's data directory: ``<app root>/data`` (the gateway's layout), or an override."""
    override = os.environ.get("PETIHT_STUDIO_DATA")
    return Path(override) if override else Path(__file__).resolve().parent.parent / "data"


STATUS_FOR = {
    "BAD_REQUEST": 400, "BAD_IMAGE": 400, "BAD_BASE_URL": 400, "NOT_FOUND": 404, "TOO_LARGE": 413,
    "NOT_CONFIGURED": 409, "NOT_SIGNED_IN": 409, "TWO_FACTOR_REQUIRED": 409, "CONFIRM_PRICE_REQUIRED": 409,
    "PRICE_CHANGED": 409, "BAD_API_KEY": 422, "VERIFIED_ONLY": 422, "MEDIA_HOST_NOT_ALLOWED": 422,
    "NOT_ENOUGH_CREDITS": 402, "PETIHT_UNREACHABLE": 502, "PETIHT_ERROR": 502, "PETIHT_TIMEOUT": 504,
    "NO_POSTER": 404,
    # Content Crew (rules 9, 10)
    "CONFIRM_TOTAL_REQUIRED": 409, "NOT_PREVIEWED": 409, "CONFIRM_POST_REQUIRED": 409, "ALREADY_POSTED": 409,
    "CHECK_PETIHT": 409, "NOT_POSTABLE": 422, "BUSY": 409,
    # Scheduled drops (rule 11)
    "CAP_TOO_LOW": 422, "SCHEDULE_LIMIT": 422, "OVER_CAP": 409,
    # Create a Petiht account
    "SIGNUP_REFUSED": 422, "ACTIVATION_REFUSED": 422, "RATE_LIMITED": 429, "TRY_AGAIN": 502,
    # Buy on petiht.com
    "TOO_MANY_LINKS": 429, "PORTAL_LINK_REFUSED": 502, "BROWSER_FAILED": 500,
}


class File:
    """A binary answer (media)."""

    def __init__(self, path: Path, ctype: str) -> None:
        self.path, self.ctype = path, ctype


class Reply:
    """A JSON answer with a status other than 200 (202 while media is still downloading)."""

    def __init__(self, status: int, data: dict[str, Any]) -> None:
        self.status, self.data = status, data


def _media_answer(st: Studio, get: Callable[[str], Path], mid: str) -> File | Reply:
    try:
        return _media(st, get(mid))
    except MediaPreparing:
        return Reply(202, {"code": "MEDIA_PREPARING", "error": "Petiht Studio is fetching this from Petiht. Ask again in a moment."})


def _s(body: dict[str, Any], key: str, required: bool = True) -> str | None:
    v = body.get(key)
    if v is None and not required:
        return None
    if not isinstance(v, str):
        raise PetihtError("BAD_REQUEST", f"'{key}' must be a string")
    return v


Handler = Callable[[Studio, dict[str, Any], dict[str, str], dict[str, list[str]]], Any]
ID = r"(?P<id>[a-z0-9][a-z0-9_-]{5,63})"
MID = rf"(?P<id>{MEDIA_ID})"  # a local creation or a Petiht gallery item (pp-1 is shorter than ID allows)
PID = r"(?P<pid>pl-[0-9a-f]{16})"  # a plan
DID = r"(?P<did>dr-[0-9a-f]{16})"  # a post draft
SID = r"(?P<sid>sc-[0-9a-f]{16})"  # a schedule
AID = r"(?P<aid>ar-[0-9a-f]{16})"  # a family archive
RID = r"(?P<rid>rm-[0-9a-f]{16})"  # a writers' room


def _health(st: Studio, *_: Any) -> dict[str, Any]:
    return {"status": "ok", "app": APP_NAME, "version": VERSION, "hostGaps": HOST_GAPS}


# (method, path regex, handler, max body). The one route table; tests walk it.
ROUTES: list[tuple[str, str, Handler, int]] = [
    ("GET", r"/health", _health, 0),
    ("GET", r"/api/health", _health, 0),
    ("GET", r"/api/status", lambda st, b, p, q: st.account.status(), 0),
    ("POST", r"/api/settings", lambda st, b, p, q: st.account.save_settings(
        baseUrl=_s(b, "baseUrl", False), apiKey=_s(b, "apiKey", False), apiSecret=_s(b, "apiSecret", False),
        language=_s(b, "language", False), useAccount=b.get("useAccount") is True, halloween=b.get("halloween")), MAX_JSON),
    ("POST", r"/api/settings/forget-keys", lambda st, b, p, q: st.account.forget_keys(), MAX_JSON),
    ("POST", r"/api/signin", lambda st, b, p, q: st.account.sign_in(_s(b, "usernameEmail"), _s(b, "password")), MAX_JSON),
    ("POST", r"/api/signin/two-factor", lambda st, b, p, q: st.account.two_factor(_s(b, "code")), MAX_JSON),
    # Create a Petiht account (spec registration; security rules 15-17).
    ("POST", r"/api/signup", lambda st, b, p, q: st.account.sign_up(b), MAX_JSON),
    ("POST", r"/api/signup/activate", lambda st, b, p, q: st.account.activate(b.get("code")), MAX_JSON),
    ("POST", r"/api/signup/resend", lambda st, b, p, q: st.account.resend_activation(), MAX_JSON),
    ("POST", r"/api/signout", lambda st, b, p, q: st.account.sign_out(), MAX_JSON),
    ("GET", r"/api/credits", lambda st, b, p, q: st.credits(), 0),
    # Buy on petiht.com (spec petiht-portal; security rules 20-22): opens a one-time link, never returns it.
    ("POST", r"/api/portal", lambda st, b, p, q: st.portal.open(b.get("to")), MAX_JSON),
    ("GET", r"/api/account/plan", lambda st, b, p, q: st.portal.plan(), 0),
    ("POST", r"/api/route", lambda st, b, p, q: st.route(b.get("text")), MAX_JSON),
    ("POST", r"/api/photos", lambda st, b, p, q: st.add_photo(b.get("name"), b.get("dataBase64")), MAX_PHOTO_BODY),
    ("POST", r"/api/quote", lambda st, b, p, q: st.quote(_s(b, "tool"), b.get("options") if isinstance(b.get("options"), dict) else {},
                                                         b.get("count", 1)), MAX_JSON),
    ("POST", r"/api/jobs", lambda st, b, p, q: {"job": st.jobs.start(_s(b, "tool"), b.get("spec") or {}, b.get("confirmPrice"))}, MAX_JSON),
    ("GET", r"/api/jobs", lambda st, b, p, q: {"jobs": st.jobs.list()}, 0),
    ("GET", r"/api/jobs/" + ID, lambda st, b, p, q: {"job": st.jobs.get(p["id"])}, 0),
    ("GET", r"/api/creations", lambda st, b, p, q: st.creations.list((q.get("filter") or ["all"])[0]), 0),
    ("GET", r"/api/creations/" + ID + r"/file", lambda st, b, p, q: _media(st, st.creations.file_path(p["id"])), 0),
    ("GET", r"/api/media/" + MID + r"/thumb", lambda st, b, p, q: _media_answer(st, st.media.thumb, p["id"]), 0),
    ("GET", r"/api/media/" + MID + r"/full", lambda st, b, p, q: _media_answer(st, st.media.full, p["id"]), 0),
    ("POST", r"/api/creations/" + MID + r"/download", lambda st, b, p, q: {"item": st.creations.download(p["id"])}, MAX_JSON),
    ("POST", r"/api/creations/" + ID + r"/delete-local", lambda st, b, p, q: {"item": st.creations.delete_local(p["id"])}, MAX_JSON),
    ("POST", r"/api/creations/open-folder", lambda st, b, p, q: {"opened": st.creations.open_folder(_s(b, "id", False))}, MAX_JSON),
    ("GET", r"/api/brandkit", lambda st, b, p, q: {"brandkit": st.brandkit.get(), "suffix": st.brandkit.suffix()}, 0),
    ("POST", r"/api/brandkit", lambda st, b, p, q: st.save_brandkit(b), MAX_JSON),
    ("GET", r"/api/media-url/thumb", lambda st, b, p, q: _media_answer(st, lambda u: st.media.by_url(u, "thumb"), (q.get("u") or [""])[0]), 0),
    ("GET", r"/api/media-url/full", lambda st, b, p, q: _media_answer(st, lambda u: st.media.by_url(u, "full"), (q.get("u") or [""])[0]), 0),
    ("GET", r"/api/brandkit/logo", lambda st, b, p, q: _media(st, st.brandkit.logo_path()), 0),
    ("GET", r"/api/skills", lambda st, b, p, q: st.skills(), 0),
    # Content Crew: plans (one confirmed total) and post drafts (preview, then Post).
    ("POST", r"/api/plans", lambda st, b, p, q: {"plan": st.plans.create(request=b.get("request"), items=b.get("items"), title=b.get("title"))}, MAX_JSON),
    ("GET", r"/api/plans", lambda st, b, p, q: {"plans": st.plans.list()}, 0),
    ("GET", r"/api/plans/" + PID, lambda st, b, p, q: {"plan": st.plans.get(p["pid"])}, 0),
    ("POST", r"/api/plans/" + PID + r"/items/(?P<n>\d{1,2})", lambda st, b, p, q: {"plan": st.plans.update_item(p["pid"], p["n"], b)}, MAX_JSON),
    ("POST", r"/api/plans/" + PID + r"/items/(?P<n>\d{1,2})/remove", lambda st, b, p, q: {"plan": st.plans.remove_item(p["pid"], p["n"])}, MAX_JSON),
    ("POST", r"/api/plans/" + PID + r"/quote", lambda st, b, p, q: st.plans.quote(p["pid"]), MAX_JSON),
    ("POST", r"/api/plans/" + PID + r"/make", lambda st, b, p, q: {"plan": st.plans.make(p["pid"], b.get("confirmTotal"))}, MAX_JSON),
    ("GET", r"/api/drafts", lambda st, b, p, q: st.list_drafts(), 0),
    ("POST", r"/api/drafts/" + DID, lambda st, b, p, q: {"draft": st.drafts.edit(p["did"], b.get("caption"))}, MAX_JSON),
    ("POST", r"/api/drafts/" + DID + r"/preview", lambda st, b, p, q: {"draft": st.drafts.preview(p["did"])}, MAX_JSON),
    ("POST", r"/api/drafts/" + DID + r"/post", lambda st, b, p, q: {"draft": st.drafts.post(p["did"], confirm=b.get("confirm"), via="page")}, MAX_JSON),
    ("POST", r"/api/drafts/" + DID + r"/delete", lambda st, b, p, q: st.drafts.delete(p["did"]), MAX_JSON),
    # Scheduled drops: a confirmed price and caps per run and per week (rule 11).
    ("GET", r"/api/schedules", lambda st, b, p, q: st.schedules.list(), 0),
    ("POST", r"/api/schedules", lambda st, b, p, q: {"schedule": st.schedules.create(b.get("schedule"), b.get("confirmPrice"))}, MAX_JSON),
    ("POST", r"/api/schedules/quote", lambda st, b, p, q: st.schedules.quote(b.get("schedule") if isinstance(b.get("schedule"), dict) else {}), MAX_JSON),
    ("GET", r"/api/schedules/" + SID, lambda st, b, p, q: {"schedule": st.schedules.get(p["sid"])}, 0),
    ("POST", r"/api/schedules/" + SID, lambda st, b, p, q: {"schedule": st.schedules.update(p["sid"], b.get("changes"), b.get("confirmPrice"))}, MAX_JSON),
    ("POST", r"/api/schedules/" + SID + r"/quote", lambda st, b, p, q: st.schedules.quote(p["sid"]), MAX_JSON),
    ("POST", r"/api/schedules/" + SID + r"/run", lambda st, b, p, q: {"schedule": st.schedules.run_now(p["sid"], b.get("confirmPrice"))}, MAX_JSON),
    ("POST", r"/api/schedules/" + SID + r"/delete", lambda st, b, p, q: st.schedules.delete(p["sid"]), MAX_JSON),
    # Family Archive: one total for a folder, a resumable batch, a memory video, a share page.
    ("GET", r"/api/archives", lambda st, b, p, q: {"archives": st.archives.list()}, 0),
    ("POST", r"/api/archives", lambda st, b, p, q: {"archive": st.archives.create(b)}, MAX_JSON),
    ("GET", r"/api/archives/" + AID, lambda st, b, p, q: {"archive": st.archives.get(p["aid"])}, 0),
    ("POST", r"/api/archives/" + AID + r"/group", lambda st, b, p, q: {"archive": st.archives.group(p["aid"], b.get("groupBy"))}, MAX_JSON),
    ("POST", r"/api/archives/" + AID + r"/quote", lambda st, b, p, q: st.archives.quote(p["aid"]), MAX_JSON),
    ("POST", r"/api/archives/" + AID + r"/start", lambda st, b, p, q: {"archive": st.archives.start(p["aid"], b.get("confirmTotal"))}, MAX_JSON),
    ("POST", r"/api/archives/" + AID + r"/stop", lambda st, b, p, q: {"archive": st.archives.stop(p["aid"])}, MAX_JSON),
    ("POST", r"/api/archives/" + AID + r"/retry/quote", lambda st, b, p, q: st.archives.retry_quote(p["aid"]), MAX_JSON),
    ("POST", r"/api/archives/" + AID + r"/retry", lambda st, b, p, q: {"archive": st.archives.retry(p["aid"], b.get("confirmTotal"))}, MAX_JSON),
    ("POST", r"/api/archives/" + AID + r"/delete", lambda st, b, p, q: st.archives.delete(p["aid"]), MAX_JSON),
    ("GET", r"/api/archives/" + AID + r"/items/(?P<n>\d{1,3})/before", lambda st, b, p, q: _media(st, st.archives.before_path(p["aid"], p["n"])), 0),
    ("POST", r"/api/archives/" + AID + r"/memory/quote", lambda st, b, p, q: st.archives.memory_quote(p["aid"], b), MAX_JSON),
    ("POST", r"/api/archives/" + AID + r"/memory", lambda st, b, p, q: st.archives.memory(p["aid"], b, b.get("confirmPrice")), MAX_JSON),
    ("POST", r"/api/archives/" + AID + r"/share", lambda st, b, p, q: st.archives.share(p["aid"], b, st.gateway), MAX_JSON),
    ("GET", r"/api/archives/" + AID + r"/share/file", lambda st, b, p, q: File(st.archives.share_file(p["aid"]), "text/html; charset=utf-8"), 0),
    # Telenovela Writers' Room: bible, outlines, continuity, free writing, one-total season, season page.
    ("GET", r"/api/rooms", lambda st, b, p, q: {"rooms": st.rooms.list()}, 0),
    ("POST", r"/api/rooms", lambda st, b, p, q: {"room": st.rooms.create(b.get("seriesId"), duration=b.get("duration", 10),
                                                                         resolution=b.get("resolution", "720p"), aspect=b.get("aspect", "9:16"))}, MAX_JSON),
    ("GET", r"/api/rooms/" + RID, lambda st, b, p, q: {"room": st.rooms.get(p["rid"])}, 0),
    ("POST", r"/api/rooms/" + RID + r"/bible", lambda st, b, p, q: {"room": st.rooms.save_bible(p["rid"], b)}, MAX_JSON),
    ("POST", r"/api/rooms/" + RID + r"/outlines", lambda st, b, p, q: {"room": st.rooms.save_outlines(p["rid"], b.get("outlines"))}, MAX_JSON),
    ("POST", r"/api/rooms/" + RID + r"/outlines/(?P<n>\d{1,2})", lambda st, b, p, q: {"room": st.rooms.update_outline(p["rid"], p["n"], b)}, MAX_JSON),
    ("POST", r"/api/rooms/" + RID + r"/check", lambda st, b, p, q: st.rooms.check(p["rid"]), MAX_JSON),
    ("POST", r"/api/rooms/" + RID + r"/write", lambda st, b, p, q: {"room": st.rooms.write(p["rid"], b.get("episodes"))}, MAX_JSON),
    ("POST", r"/api/rooms/" + RID + r"/season/quote", lambda st, b, p, q: st.rooms.quote_season(p["rid"]), MAX_JSON),
    ("POST", r"/api/rooms/" + RID + r"/season/make", lambda st, b, p, q: {"room": st.rooms.make_season(p["rid"], b.get("confirmTotal"))}, MAX_JSON),
    ("POST", r"/api/rooms/" + RID + r"/season/stop", lambda st, b, p, q: {"room": st.rooms.stop(p["rid"])}, MAX_JSON),
    ("POST", r"/api/rooms/" + RID + r"/page", lambda st, b, p, q: st.rooms.season_page(p["rid"], b, st.gateway), MAX_JSON),
    ("GET", r"/api/rooms/" + RID + r"/page/file", lambda st, b, p, q: File(st.rooms.page_file(p["rid"]), "text/html; charset=utf-8"), 0),
    ("POST", r"/api/rooms/" + RID + r"/delete", lambda st, b, p, q: st.rooms.delete(p["rid"]), MAX_JSON),
    ("GET", r"/api/telenovela/config", lambda st, b, p, q: st.tn("config", b), 0),
    ("GET", r"/api/telenovela/series", lambda st, b, p, q: st.tn("series", b), 0),
    ("POST", r"/api/telenovela/(?P<action>series-get|series-save|series-delete|character-save|character-delete|episode-new|episode-save)",
     lambda st, b, p, q: st.tn(p["action"], b), MAX_JSON),
]
_COMPILED = [(m, re.compile(rx + r"$"), h, cap) for m, rx, h, cap in ROUTES]
UNSIGNED = {"/health"}


def _media(st: Studio, path: Path) -> File:
    return File(path, st.media_type(path))


def match(method: str, route: str) -> tuple[Handler, dict[str, str], int] | None:
    for m, rx, h, cap in _COMPILED:
        mm = rx.match(route)
        if mm and m == method:
            return h, mm.groupdict(), cap
    return None


def make_handler(studio: Studio) -> type[BaseHTTPRequestHandler]:
    class H(BaseHTTPRequestHandler):
        server_version = "PetihtStudio/0.1"

        def log_message(self, fmt: str, *args: Any) -> None:  # never log bodies or query strings
            logger.info("%s %s", self.command, self.path.split("?", 1)[0])

        def _json(self, status: int, data: Any) -> None:
            out = json.dumps(data, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(out)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(out)

        def _file(self, f: File) -> None:
            size = f.path.stat().st_size
            self.send_response(200)
            self.send_header("Content-Type", f.ctype)
            self.send_header("Content-Length", str(size))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Content-Disposition", f'inline; filename="{f.path.name}"')
            self.end_headers()
            with open(f.path, "rb") as fh:
                while chunk := fh.read(256 * 1024):
                    self.wfile.write(chunk)

        def _authorized(self, method: str, route: str, raw: bytes) -> bool:
            if route in UNSIGNED:
                return True
            if not verify_proxy_request(self.headers.get("X-KiroCrew-Proxy", ""), method=method, target=self.path, body=raw):
                return False
            nonce = self.headers.get("X-KiroCrew-Proxy-Nonce")
            v2 = self.headers.get("X-KiroCrew-Proxy-V2")
            if verify_proxy_request_v2 is not None and nonce and v2:
                return bool(verify_proxy_request_v2(v2, nonce, method=method, target=self.path, body=raw, replay_cache=_REPLAY_CACHE))
            return True

        def _serve(self, method: str) -> None:
            path, _, query = self.path.partition("?")
            route = path.rstrip("/") or "/"
            try:
                length = int(self.headers.get("Content-Length") or 0)
            except ValueError:
                length = -1
            found = match(method, route)
            cap = found[2] if found else MAX_JSON
            if length < 0 or length > cap:
                # Read and drop a moderately oversized body first, so the client is not cut off
                # while still sending (ConnectionAbortedError on Windows, seen in Dokiman Desk).
                if 0 < length <= DRAIN_LIMIT:
                    self.rfile.read(length)
                self.close_connection = True
                self._json(413, {"error": "request too large", "code": "TOO_LARGE"})
                return
            raw = self.rfile.read(length) if length else b""
            if not self._authorized(method, route, raw):
                self._json(401, {"error": "unauthorized", "code": "UNAUTHORIZED"})
                return
            if not found:
                self._json(404, {"error": "not found", "code": "NOT_FOUND"})
                return
            handler, params, _ = found
            try:
                body = json.loads(raw.decode("utf-8")) if raw else {}
                if not isinstance(body, dict):
                    raise PetihtError("BAD_REQUEST", "JSON object expected")
                from urllib.parse import parse_qs

                out = handler(studio, body, params, parse_qs(query))
                if isinstance(out, File):
                    self._file(out)
                elif isinstance(out, Reply):
                    self._json(out.status, out.data)
                else:
                    self._json(200, out)
            except PetihtError as e:
                studio.on_error(e)
                self._json(STATUS_FOR.get(e.code, 400), {"error": e.message, "code": e.code, **({"extra": e.extra} if e.extra else {})})
            except (UnicodeDecodeError, json.JSONDecodeError):
                self._json(400, {"error": "invalid JSON", "code": "BAD_REQUEST"})
            except Exception:  # noqa: BLE001
                logger.exception("%s %s failed", method, route)
                self._json(500, {"error": "Something went wrong in Petiht Studio.", "code": "INTERNAL"})

        def do_GET(self) -> None:  # noqa: N802
            self._serve("GET")

        def do_POST(self) -> None:  # noqa: N802
            self._serve("POST")

    return H


class Server(ThreadingHTTPServer):
    # From the Kiro Crew scaffold: on Windows SO_REUSEADDR would let a second copy
    # bind a port with a live listener, so the bind must be allowed to fail there.
    allow_reuse_address = not sys.platform.startswith("win")
    daemon_threads = True


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    port = int(os.environ.get("PORT", "9100"))
    studio = Studio(data_dir(), owner="server")
    studio.jobs.resume_all()
    studio.archives.resume_all()  # after the jobs: a batch goes on where it stopped (family-archive FA2.5)
    studio.rooms.resume_all()  # the same for a season being written or made (writers-room WR4.2)
    logger.info("%s backend on 127.0.0.1:%d (host gaps=%s)", APP_NAME, port, HOST_GAPS)
    Server(("127.0.0.1", port), make_handler(studio)).serve_forever()


if __name__ == "__main__":
    main()
