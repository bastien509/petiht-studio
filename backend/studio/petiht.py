"""Petiht API client: the only code in the app that sends anything to Petiht.

Mirrors the Flutter helper ``sendAPIRequest`` / ``getSecureHeaders``
(flutterversion/Source/lib/utilities/functions.dart) and the server check
``valid_api_request`` (includes/functions.php):

    x-api-key:    the system API key
    x-timestamp:  unix seconds (Petiht refuses more than 300 s off)
    x-signature:  hex(HMAC-SHA256(key = system API secret, message = timestamp))
    x-auth-token: the member's token, after sign-in

JSON bodies are sent as ``application/json`` (Petiht's ``expressJSON`` reads
php://input); uploads are multipart with the file in ``file``.

Rules kept here:
- No retry, ever. A paid call is sent once; a timeout is reported, not repeated.
- Redirects are followed only to the same origin (urllib would otherwise copy the
  API key header to whatever host a redirect names).
- Secrets never appear in an error: ``scrub`` removes them from every message.
- Media downloads carry no Petiht headers and only reach allowed hosts.
"""
from __future__ import annotations

import hashlib
import hmac
import ipaddress
import json
import os
import re
import socket
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path
from typing import Any, Callable, Iterable

# The Petiht Studio bridge on petiht.com (apis/studio): users sign in with their own
# Petiht account and no API key; petiht.com signs the requests on the server.
DEFAULT_BASE_URL = "https://petiht.com/apis/studio"
DIRECT_BASE_URL = "https://petiht.com/apis/php"


def is_bridge(url: str) -> bool:
    """True for the Petiht Studio bridge (no API key needed), false for the direct API."""
    try:
        return urllib.parse.urlsplit(url.strip()).path.rstrip("/").endswith("/apis/studio")
    except (AttributeError, ValueError):
        return False
# ai/skills/catalog is empty without a build number (skills.php _skAppBuild). 42 is the
# Flutter build (pubspec 1.2.37+42); this app supports the same skill input types.
APP_BUILD = "42"
LANG_HEADER = {"en": "en_us", "ht": "ht_HT", "fr": "fr_FR"}
MAX_JSON_ANSWER = 8 * 1024 * 1024
LOOPBACK_HOSTS = {"127.0.0.1", "localhost", "::1"}


class PetihtError(Exception):
    """A refusal or failure, with a stable code for the page and plain words."""

    def __init__(self, code: str, message: str, status: int | None = None, extra: dict[str, Any] | None = None) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status
        self.extra = extra or {}

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {"code": self.code, "message": self.message}
        if self.extra:
            out["extra"] = self.extra
        return out


def _is_loopback(host: str) -> bool:
    if host in LOOPBACK_HOSTS:
        return True
    try:
        return ipaddress.ip_address(host).is_loopback
    except ValueError:
        return False


def _is_petiht_host(host: str) -> bool:
    return host == "petiht.com" or host.endswith(".petiht.com")


def check_base_url(url: str) -> str:
    """The base URL, normalised, or BAD_BASE_URL.

    Allowed: https on petiht.com or a subdomain; http or https on loopback (tests and
    local development). Nothing else, so the key, secret and password can only go to
    Petiht or to this computer.
    """
    if not isinstance(url, str) or not url.strip() or len(url) > 300:
        raise PetihtError("BAD_BASE_URL", "Enter the Petiht API address, like https://petiht.com/apis/php")
    url = url.strip().rstrip("/")
    p = urllib.parse.urlsplit(url)
    host = (p.hostname or "").lower()
    if p.username or p.password or p.query or p.fragment or not host:
        raise PetihtError("BAD_BASE_URL", "The Petiht API address must be a plain https address on petiht.com")
    if _is_loopback(host):
        if p.scheme not in ("http", "https"):
            raise PetihtError("BAD_BASE_URL", "The Petiht API address must start with https://")
        return url
    if p.scheme != "https" or not _is_petiht_host(host):
        raise PetihtError("BAD_BASE_URL", "The Petiht API address must be https on petiht.com")
    return url


def sign(api_secret: str, timestamp: str) -> str:
    return hmac.new(api_secret.encode("utf-8"), timestamp.encode("utf-8"), hashlib.sha256).hexdigest()


def _scrub_text(text: str, secrets: Iterable[str]) -> str:
    for s in secrets:
        if s and len(s) >= 4:
            text = text.replace(s, "[hidden]")
    return text


_FUNDS = ("wallet", "balance", "credit", "portefeuille", "solde", "kredi")
_SHORT = ("insufficient", "insuffisant", "not enough", "no enough", "pas assez", "recharge", "pa ase")


def looks_like_insufficient(message: str, status: int | None, error_code: str | None = None) -> bool:
    """Port of the Flutter ``isInsufficientBalanceError`` (generation_blocked_dialog.dart)."""
    if error_code in ("insufficient_wallet", "insufficient_credits"):
        return True
    if status == 402:
        return True
    m = (message or "").lower()
    return bool(m) and any(f in m for f in _FUNDS) and any(s in m for s in _SHORT)


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):  # noqa: D401
        return None  # handled by PetihtClient, same origin only


class PetihtClient:
    def __init__(
        self,
        base_url: str,
        api_key: str,
        api_secret: str,
        token: str | None = None,
        *,
        lang: str = "en",
        timeout: float = 20.0,
        clock: Callable[[], float] = time.time,
        media_hosts: Iterable[str] = (),
    ) -> None:
        self.base_url = check_base_url(base_url)
        self.bridge = is_bridge(self.base_url)
        if not self.bridge and (not api_key or not api_secret):
            raise PetihtError("NOT_CONFIGURED", "Add the Petiht API key and secret in Settings.")
        self._key = api_key
        self._secret = api_secret
        self._token = token or ""
        self.lang = lang if lang in LANG_HEADER else "en"
        self.timeout = timeout
        self.clock = clock
        self.media_hosts = {h.lower() for h in media_hosts if h}
        host = (urllib.parse.urlsplit(self.base_url).hostname or "").lower()
        self._base_host = host
        self._loopback = _is_loopback(host)
        handlers: list[Any] = [_NoRedirect()]
        if self._loopback:
            handlers.append(urllib.request.ProxyHandler({}))
        self._opener = urllib.request.build_opener(*handlers)

    # -- secrets -------------------------------------------------------------
    def scrub(self, text: str) -> str:
        return _scrub_text(text, (self._key, self._secret, self._token))

    @property
    def signed_in(self) -> bool:
        return bool(self._token)

    # -- headers -------------------------------------------------------------
    def headers(self, auth: bool = True) -> dict[str, str]:
        ts = str(int(self.clock()))
        h = {
            "x-app-build": APP_BUILD,
            "x-lang": LANG_HEADER[self.lang],
            "Accept": "application/json",
            "User-Agent": "PetihtStudio/0.1 (Kiro Crew app)",
        }
        if self._key and self._secret:
            # Direct API mode. Through the bridge, petiht.com signs on the server instead.
            h.update({"x-api-key": self._key, "x-timestamp": ts, "x-signature": sign(self._secret, ts)})
        if auth and self._token:
            h["x-auth-token"] = self._token
        return h

    def url(self, path: str, query: dict[str, Any] | None = None) -> str:
        path = path.lstrip("/")
        if not re.fullmatch(r"[a-z0-9_\-/]+", path):
            raise PetihtError("BAD_REQUEST", "bad Petiht path")
        u = f"{self.base_url}/{path}"
        if query:
            u += "?" + urllib.parse.urlencode({k: v for k, v in query.items() if v is not None})
        return u

    # -- requests ------------------------------------------------------------
    def get(self, path: str, query: dict[str, Any] | None = None, *, timeout: float | None = None, auth: bool = True) -> dict[str, Any]:
        return self._send("GET", self.url(path, query), None, {}, timeout, auth)

    def post(self, path: str, body: dict[str, Any] | None = None, *, timeout: float | None = None, auth: bool = True) -> dict[str, Any]:
        raw = json.dumps(body or {}, ensure_ascii=False).encode("utf-8")
        return self._send("POST", self.url(path), raw, {"Content-Type": "application/json"}, timeout, auth)

    def upload(
        self,
        path: str,
        *,
        filename: str,
        data: bytes,
        content_type: str,
        fields: dict[str, str] | None = None,
        file_field: str = "file",
        timeout: float | None = None,
    ) -> dict[str, Any]:
        boundary = "----PetihtStudio" + uuid.uuid4().hex
        parts: list[bytes] = []
        for k, v in (fields or {}).items():
            parts.append(
                f'--{boundary}\r\nContent-Disposition: form-data; name="{_q(k)}"\r\n\r\n{v}\r\n'.encode("utf-8")
            )
        parts.append(
            (
                f'--{boundary}\r\nContent-Disposition: form-data; name="{_q(file_field)}"; filename="{_q(filename)}"\r\n'
                f"Content-Type: {content_type}\r\n\r\n"
            ).encode("utf-8")
            + data
            + b"\r\n"
        )
        parts.append(f"--{boundary}--\r\n".encode("utf-8"))
        body = b"".join(parts)
        return self._send(
            "POST", self.url(path), body, {"Content-Type": f"multipart/form-data; boundary={boundary}"}, timeout or 120, True
        )

    def _send(
        self, method: str, url: str, body: bytes | None, extra: dict[str, str], timeout: float | None, auth: bool
    ) -> dict[str, Any]:
        origin = urllib.parse.urlsplit(url)[:2]
        for _hop in range(4):
            req = urllib.request.Request(url, data=body, method=method)
            for k, v in {**self.headers(auth), **extra}.items():
                req.add_header(k, v)
            try:
                with self._opener.open(req, timeout=timeout or self.timeout) as r:
                    return self._parse(r.status, r.read(MAX_JSON_ANSWER + 1), r.headers.get("Content-Type", ""))
            except urllib.error.HTTPError as e:
                if e.code in (301, 302, 303, 307, 308):
                    loc = e.headers.get("Location") or ""
                    nxt = urllib.parse.urljoin(url, loc)
                    e.close()
                    if not loc or urllib.parse.urlsplit(nxt)[:2] != origin:
                        raise PetihtError("PETIHT_ERROR", "Petiht sent the request somewhere else; it was not followed.", e.code)
                    url = nxt
                    continue
                try:
                    raw = e.read(MAX_JSON_ANSWER + 1)
                finally:
                    e.close()
                return self._parse(e.code, raw, e.headers.get("Content-Type", ""))
            except (socket.timeout, TimeoutError):
                raise PetihtError("PETIHT_TIMEOUT", "Petiht did not answer in time.") from None
            except urllib.error.URLError as e:
                if isinstance(e.reason, (socket.timeout, TimeoutError)):
                    raise PetihtError("PETIHT_TIMEOUT", "Petiht did not answer in time.") from None
                raise PetihtError("PETIHT_UNREACHABLE", "Petiht can't be reached. Check your internet and try again.") from None
            except (ConnectionError, OSError):
                raise PetihtError("PETIHT_UNREACHABLE", "Petiht can't be reached. Check your internet and try again.") from None
        raise PetihtError("PETIHT_ERROR", "Petiht redirected too many times.")

    def _parse(self, status: int, raw: bytes, content_type: str) -> dict[str, Any]:
        if len(raw) > MAX_JSON_ANSWER:
            raise PetihtError("PETIHT_ERROR", "Petiht's answer was too large.", status)
        try:
            body = json.loads(raw.decode("utf-8")) if raw.strip() else {}
        except (UnicodeDecodeError, json.JSONDecodeError):
            body = None
        if not isinstance(body, dict):
            # Marked, so a caller can tell "Petiht answered without JSON" from a refusal Petiht explained.
            if 200 <= status < 300:
                raise PetihtError("PETIHT_ERROR", "Petiht sent an answer this app does not understand.", status, {"answer": "not-json"})
            raise PetihtError("PETIHT_ERROR", f"Petiht had a problem (HTTP {status}). Try again later.", status, {"answer": "not-json"})
        if 200 <= status < 300 and body.get("status") != "error":
            return body
        message = body.get("message") or body.get("error") or f"Petiht refused the request (HTTP {status})."
        message = self.scrub(str(message))[:400]
        extra = {k: body[k] for k in ("price_changed", "cost", "error_code") if k in body}
        low = message.lower()
        if body.get("price_changed") is True:
            raise PetihtError("PRICE_CHANGED", message, status, extra)
        if status == 401 and "api key" in low:
            raise PetihtError("BAD_API_KEY", "Petiht did not accept the API key and secret. Check them in Settings.", status)
        if status == 401 and ("logged in" in low or "sign in" in low or "session" in low):
            raise PetihtError("NOT_SIGNED_IN", "You are signed out of Petiht. Sign in again in Settings.", status)
        if looks_like_insufficient(message, status, str(body.get("error_code") or "") or None):
            raise PetihtError("NOT_ENOUGH_CREDITS", message, status, extra)
        if body.get("pro_required") is True:
            raise PetihtError("PRO_REQUIRED", "Story video is for Petiht Pro members. Upgrade in the Petiht app.", status)
        if status == 403 and any(v in low for v in ("verified", "verifye", "vérifi")):
            raise PetihtError("VERIFIED_ONLY", message, status)
        raise PetihtError("PETIHT_ERROR", message, status, extra)

    # -- media ---------------------------------------------------------------
    def media_allowed(self, url: str) -> bool:
        p = urllib.parse.urlsplit(url)
        host = (p.hostname or "").lower()
        if not host or p.username or p.password:
            return False
        if p.scheme == "https" and (_is_petiht_host(host) or host == self._base_host or host in self.media_hosts):
            return True
        # Loopback media only when Petiht itself is on loopback (tests, local development).
        return self._loopback and p.scheme in ("http", "https") and _is_loopback(host)

    def download(self, url: str, dest_dir: Path, stem: str, *, max_bytes: int = 600 * 1024 * 1024) -> tuple[Path, str]:
        """Save a media URL Petiht returned into dest_dir as <stem>.<ext>. No Petiht headers are sent."""
        if not isinstance(url, str) or not self.media_allowed(url):
            host = urllib.parse.urlsplit(url if isinstance(url, str) else "").hostname or "?"
            raise PetihtError("MEDIA_HOST_NOT_ALLOWED", f"The result is on {host}, which is not a Petiht address, so it was not downloaded.")
        req = urllib.request.Request(url, headers={"User-Agent": "PetihtStudio/0.1 (Kiro Crew app)"})
        dest_dir.mkdir(parents=True, exist_ok=True)
        tmp = dest_dir / f".{stem}.{uuid.uuid4().hex}.part"
        try:
            with self._opener.open(req, timeout=120) as r:
                ctype = (r.headers.get("Content-Type") or "").split(";")[0].strip().lower()
                total = 0
                with open(tmp, "wb") as f:
                    while True:
                        chunk = r.read(256 * 1024)
                        if not chunk:
                            break
                        total += len(chunk)
                        if total > max_bytes:
                            raise PetihtError("PETIHT_ERROR", "The result file is too large to download.")
                        f.write(chunk)
            ext = _ext_for(ctype, url, tmp)
            final = dest_dir / f"{stem}.{ext}"
            os.replace(tmp, final)
            return final, ctype
        except PetihtError:
            raise
        except urllib.error.HTTPError as e:
            raise PetihtError("PETIHT_ERROR", f"The result could not be downloaded (HTTP {e.code}).") from None
        except (socket.timeout, TimeoutError):
            raise PetihtError("PETIHT_TIMEOUT", "The download took too long.") from None
        except (urllib.error.URLError, OSError):
            raise PetihtError("PETIHT_UNREACHABLE", "Petiht can't be reached. Check your internet and try again.") from None
        finally:
            if tmp.exists():
                try:
                    tmp.unlink()
                except OSError:
                    pass


_CTYPE_EXT = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
    "video/mp4": "mp4",
    "video/quicktime": "mov",
    "video/webm": "webm",
}


def _ext_for(ctype: str, url: str, path: Path) -> str:
    kind = sniff_media(path.read_bytes()[:32]) if path.exists() else None
    if kind:
        return kind
    if ctype in _CTYPE_EXT:
        return _CTYPE_EXT[ctype]
    ext = os.path.splitext(urllib.parse.urlsplit(url).path)[1].lower().lstrip(".")
    return ext if ext in ("jpg", "jpeg", "png", "webp", "gif", "mp4", "mov", "webm") else "bin"


def sniff_image(head: bytes) -> str | None:
    """Image type by magic bytes: jpg, png, gif, webp, or None."""
    if head[:3] == b"\xff\xd8\xff":
        return "jpg"
    if head[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if head[:4] == b"GIF8":
        return "gif"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "webp"
    return None


def sniff_media(head: bytes) -> str | None:
    img = sniff_image(head)
    if img:
        return img
    if head[4:8] == b"ftyp":
        return "mov" if head[8:10] == b"qt" else "mp4"
    if head[:4] == b"\x1a\x45\xdf\xa3":
        return "webm"
    return None


IMAGE_CTYPE = {"jpg": "image/jpeg", "png": "image/png", "gif": "image/gif", "webp": "image/webp"}


def _q(s: str) -> str:
    return s.replace("\\", "_").replace('"', "_").replace("\r", "_").replace("\n", "_")
