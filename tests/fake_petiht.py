"""A fake Petiht API on 127.0.0.1 for the tests. Tests never call petiht.com.

It checks what the real server checks (includes/functions.php valid_api_request,
apis/php/utils/functions.php isUserAuthenticated):
  - x-api-key equals the system key,
  - x-timestamp within 300 s of now,
  - x-signature == hex(HMAC-SHA256(secret, timestamp)),
  - x-auth-token is a token it issued, on every route except auth/*.
A request that fails a check gets the real error ("The API key is invalid", 401, or
"You are not logged in", 401) and is counted in ``header_failures``.

Response shapes mirror the Petiht modules read for this build (quick_post.php,
goat_studio.php, petiht_pro.php, telenovela.php, skills.php, wallet/controller.php,
auth/controller.php + class-user.php). Every request is recorded in ``requests``.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import re
import secrets
import threading
import time
import urllib.parse
from dataclasses import dataclass, field
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any

PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15\xc4\x89"
    b"\x00\x00\x00\rIDATx\x9cc\xf8\xcf\xc0\xf0\x1f\x00\x05\x00\x01\xff\x89\x99=\x1d\x00\x00\x00\x00IEND\xaeB`\x82"
)
MP4 = b"\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00mp42isom" + b"\x00" * 64

# The real table from includes/video_credits.php video_credits_omni_flash_i2v_cost_vc.
OMNI = {
    "360p": {5: 41.0, 8: 55.0, 10: 57.0, 15: 86.0},
    "720p": {5: 75.0, 8: 109.0, 10: 124.0, 15: 187.0},
    "1080p": {5: 100.0, 8: 150.0, 10: 175.0, 15: 263.0},
}


@dataclass
class Rec:
    method: str
    path: str
    query: dict[str, list[str]]
    headers: dict[str, str]
    body: bytes
    json: Any
    ok_headers: bool


@dataclass
class FakePetiht:
    api_key: str
    api_secret: str
    username: str
    password: str
    user_id: int = 77
    two_factor: bool = False
    two_factor_code: str = "424242"
    video_credits: float = 500.0
    restore_cost_usd: float = 0.21
    restore_cost_agc: float = 21.0
    omni: dict = field(default_factory=lambda: {r: dict(v) for r, v in OMNI.items()})
    # how many status polls a job stays "processing" before it completes
    polls_until_done: int = 2
    # original upload file names whose generation fails (refunded, like Petiht)
    fail_names: set = field(default_factory=set)
    # 1-based numbers of restore/video generations that fail (counted across the session)
    fail_generations: set = field(default_factory=set)
    # paths that are processed and charged but whose answer is never sent (connection dropped)
    drop_answer_on: set = field(default_factory=set)
    # override the cost the next config call reports, to simulate a price change between quote and job
    price_bumps: dict = field(default_factory=dict)
    # seconds to wait before answering a media file (a slow download)
    media_delay: float = 0.0
    # text-to-image (ai/goat/config image_tiers[standard])
    image_cost_usd: float = 0.08
    image_cost_agc: float = 8.0
    # the member may publish posts (user can_publish_posts)
    can_publish: bool = True
    # episode-write answers with a title and scene made from the idea (off: the fixed "Lakay Grann" answer)
    write_varies: bool = False
    # sign-up (includes/class-user.php sign_up): new accounts need the emailed code first
    activation_required: bool = False
    activation_code: str = "482910"
    # answer sign-up like today's Petiht Studio bridge, which does not offer it (404 NOT_FOUND)
    bridge_signup_closed: bool = False
    # accounts allowed per IP before "max_accounts" (429); 0 = no limit
    max_accounts: int = 0
    # a set answer for auth/signup (a _Reply), as the live bridge sends it
    signup_reply: Any = None
    # packages/status (packages/controller.php getProStatus)
    is_pro_member: bool = False
    package_name: str = "Pro Monthly"
    # studio/portal_link (includes/studio_portal_link.php): links per user in 10 minutes before 429
    portal_max: int = 20
    # a set answer for studio/portal_link (a _Reply), e.g. a link to another host
    portal_reply: Any = None

    def __post_init__(self) -> None:
        self.requests: list[Rec] = []
        self.media_requests: list[tuple[str, dict[str, str]]] = []  # (path, headers) of media GETs
        self.posts: list[dict] = []  # what ai/post-to-feed published
        self.images_made: list[dict] = []  # bodies of ai/goat/generate-image
        self.header_failures: list[str] = []
        self.tokens: set[str] = set()
        self.lock = threading.Lock()
        self.n = 0
        self.uploads: dict[str, str] = {}  # url -> original filename
        self.files: dict[str, tuple[bytes, str]] = {}  # /content/uploads/... -> (bytes, ctype)
        self.goat: dict[int, dict] = {}
        self.ppv: dict[int, dict] = {}
        self.series: dict[int, dict] = {}
        self.chars: dict[int, dict] = {}
        self.episodes: dict[int, dict] = {}
        self.runs: dict[int, dict] = {}
        self.signups: list[dict] = []  # accounts made: {user_id, username, email, token, activated}
        self.activation_emails: list[str] = []  # codes "emailed" (sign-up and resend)
        self.portal_codes: list[str] = []  # one-time codes handed out by studio/portal_link
        self.skills = [
            {
                "slug": "studio-portrait",
                "kind": "image",
                "category": "portrait",
                "title": "Studio portrait",
                "subtitle": "A clean studio photo from a selfie",
                "title_key": "",
                "subtitle_key": "",
                "cover_url": "",
                "sample_urls": [],
                "cost_credits": 15.0,
                "inputs": [
                    {"key": "photo", "type": "image", "required": True},
                    {"key": "backdrop", "type": "choice", "required": True, "options": ["white", "blue"],
                     "option_labels": {"white": "White", "blue": "Blue"}},
                    {"key": "name", "type": "text", "required": False, "max": 40},
                ],
            },
            {
                "slug": "video-only-skill",
                "kind": "image",
                "category": "x",
                "title": "Needs a future input type",
                "subtitle": "",
                "title_key": "",
                "subtitle_key": "",
                "cover_url": "",
                "sample_urls": [],
                "cost_credits": 5.0,
                "inputs": [{"key": "clip", "type": "audio", "required": True}],
            },
        ]
        self._httpd: ThreadingHTTPServer | None = None

    # -- lifecycle -----------------------------------------------------------
    def start(self, port: int = 0) -> None:
        self._httpd = ThreadingHTTPServer(("127.0.0.1", port), _make_handler(self))
        self._httpd.daemon_threads = True
        threading.Thread(target=self._httpd.serve_forever, daemon=True).start()

    def stop(self) -> None:
        if self._httpd:
            self._httpd.shutdown()
            self._httpd.server_close()
            self._httpd = None

    @property
    def origin(self) -> str:
        assert self._httpd
        return f"http://127.0.0.1:{self._httpd.server_address[1]}"

    @property
    def base_url(self) -> str:
        return self.origin + "/apis/php"

    @property
    def uploads_base(self) -> str:
        return self.origin + "/content/uploads"

    # -- helpers for tests ---------------------------------------------------
    def calls(self, path: str) -> list[Rec]:
        return [r for r in self.requests if r.path == path]

    def next_id(self) -> int:
        with self.lock:
            self.n += 1
            return self.n

    def store_file(self, rel: str, data: bytes, ctype: str) -> str:
        self.files["/content/uploads/" + rel] = (data, ctype)
        return f"{self.uploads_base}/{rel}"

    def omni_cost(self, d: int, r: str) -> float:
        return float(self.omni.get(r, self.omni["1080p"]).get(d, self.omni.get(r, self.omni["1080p"])[8]))


class _Reply(Exception):
    def __init__(self, status: int, body: dict | None = None, raw: tuple[bytes, str] | None = None, drop: bool = False):
        self.status = status
        self.body = body
        self.raw = raw
        self.drop = drop


def _ok(data: Any = None, **extra: Any) -> _Reply:
    body = {"status": "success", "data": data if data is not None else [], "timestamp": time.strftime("%Y-%m-%d %H:%M:%S")}
    body.update(extra)
    return _Reply(200, body)


def _err(status: int, message: str, **extra: Any) -> _Reply:
    return _Reply(status, {"status": "error", "message": message, "timestamp": "now", **extra})


def _make_handler(f: FakePetiht):
    class H(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, *a: Any) -> None:
            pass

        def _send(self, rep: _Reply) -> None:
            if rep.drop:
                self.close_connection = True
                try:
                    self.connection.shutdown(2)
                except OSError:
                    pass
                return
            if rep.raw is not None:
                data, ctype = rep.raw
            else:
                data, ctype = json.dumps(rep.body).encode(), "application/json"
            self.send_response(rep.status)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def _handle(self, method: str) -> None:
            u = urllib.parse.urlsplit(self.path)
            n = int(self.headers.get("Content-Length") or 0)
            raw = self.rfile.read(n) if n else b""
            hdrs = {k.lower(): v for k, v in self.headers.items()}
            try:
                if u.path.startswith("/content/uploads/"):
                    f.media_requests.append((u.path, hdrs))
                    if f.media_delay:
                        time.sleep(f.media_delay)
                    item = f.files.get(u.path)
                    raise _Reply(200, raw=item) if item else _Reply(404, raw=(b"not found", "text/plain"))
                if not u.path.startswith("/apis/php/"):
                    raise _err(404, "Not found")
                path = u.path[len("/apis/php/"):]
                js = None
                if hdrs.get("content-type", "").startswith("application/json") and raw:
                    js = json.loads(raw)
                rec = Rec(method, path, urllib.parse.parse_qs(u.query), hdrs, raw, js, False)
                f.requests.append(rec)
                rec.ok_headers = self._check_headers(hdrs, path)
                route(f, method, path, urllib.parse.parse_qs(u.query), hdrs, raw, js or {})
                raise _err(404, "Not found")
            except _Reply as rep:
                self._send(rep)

        def _check_headers(self, h: dict[str, str], path: str) -> bool:
            if h.get("x-api-key") != f.api_key:
                f.header_failures.append(f"{path}: x-api-key")
                raise _err(401, "The API key is invalid")
            ts = h.get("x-timestamp", "")
            if not ts.isdigit() or abs(time.time() - int(ts)) > 300:
                f.header_failures.append(f"{path}: x-timestamp")
                raise _err(401, "The API key is invalid")
            want = hmac.new(f.api_secret.encode(), ts.encode(), hashlib.sha256).hexdigest()
            if not hmac.compare_digest(want, h.get("x-signature", "")):
                f.header_failures.append(f"{path}: x-signature")
                raise _err(401, "The API key is invalid")
            public = path.startswith(("auth/signin", "auth/two_factor", "auth/signup"))
            if not public and h.get("x-auth-token") not in f.tokens:
                f.header_failures.append(f"{path}: x-auth-token")
                raise _err(401, "You are not logged in")
            return True

        def do_GET(self) -> None:  # noqa: N802
            self._handle("GET")

        def do_POST(self) -> None:  # noqa: N802
            self._handle("POST")

    return H


def _multipart(h: dict[str, str], raw: bytes) -> tuple[dict[str, str], dict[str, tuple[str, bytes]]]:
    m = re.search(r"boundary=(.+)", h.get("content-type", ""))
    if not m:
        raise _err(400, "No image uploaded or upload error")
    b = ("--" + m.group(1)).encode()
    fields: dict[str, str] = {}
    files: dict[str, tuple[str, bytes]] = {}
    for part in raw.split(b)[1:]:
        if part.startswith(b"--"):
            break
        head, _, body = part.lstrip(b"\r\n").partition(b"\r\n\r\n")
        body = body[:-2] if body.endswith(b"\r\n") else body
        name = re.search(rb'name="([^"]*)"', head)
        fn = re.search(rb'filename="([^"]*)"', head)
        if not name:
            continue
        if fn:
            files[name.group(1).decode()] = (fn.group(1).decode(), body)
        else:
            fields[name.group(1).decode()] = body.decode()
    return fields, files


def _user(f: FakePetiht) -> dict:
    return {"user_id": str(f.user_id), "user_name": f.username, "user_firstname": "Manman", "user_lastname": "Jo",
            "user_email": "manmanjo@example.com"}


def route(f: FakePetiht, method: str, path: str, q: dict, h: dict, raw: bytes, body: dict) -> None:
    # ---- auth ----
    if path == "auth/signin" and method == "POST":
        if body.get("username_email") != f.username:
            raise _err(400, "The username you entered does not belong to any account")
        if body.get("password") != f.password:
            raise _err(400, "The password you entered is incorrect")
        if f.two_factor:
            raise _ok({"2FA": True, "user_id": str(f.user_id), "method": "Email", "connecting_account": False})
        tok = secrets.token_hex(16)
        f.tokens.add(tok)
        raise _ok({"token": tok, "user": _user(f)})
    if path == "auth/two_factor_authentication" and method == "POST":
        if body.get("two_factor_key") != f.two_factor_code or str(body.get("user_id")) != str(f.user_id):
            raise _err(400, "Invalid code, please try again")
        tok = secrets.token_hex(16)
        f.tokens.add(tok)
        raise _ok({"token": tok, "user": _user(f)})
    if path in ("auth/signup", "auth/activation", "auth/activation_resend") and method == "POST":
        _signup(f, path, h, body)
    if path == "auth/signout" and method == "POST":
        f.tokens.discard(h.get("x-auth-token"))
        raise _ok()
    if path == "wallet/balance" and method == "GET":
        # wallet/controller.php: ai_gen_credits is the same number as video_credits.
        raise _ok({"balance": 3.5, "video_credits": f.video_credits, "ai_gen_credits": f.video_credits, "market_balance": 0})
    if path == "packages/status" and method == "GET":
        pro = f.is_pro_member
        raise _ok({"is_pro": pro, "amalie_ai_access": pro, "package_id": 2 if pro else None,
                   "package_name": f.package_name if pro else None, "subscription_date": "2026-12-04 10:00:00" if pro else None,
                   "wallet_balance": 3.5})
    if path == "studio/portal_link" and method == "POST":
        if f.portal_reply is not None:
            raise f.portal_reply
        if len(f.portal_codes) >= f.portal_max:
            raise _err(429, "Too many requests. Try again in a few minutes")
        to = body.get("to")
        target = to if to in ("credits", "pro", "topup", "dashboard") else "dashboard"
        code = secrets.token_hex(24)  # 48 hex characters, like studio_portal_link_create
        f.portal_codes.append(code)
        raise _ok({"url": f"https://petiht.com/portal/studio-login?c={code}&to={target}", "target": target, "expires_in": 120})

    # ---- uploads ----
    if path in ("ai/goat/upload", "ai/petiht-pro/upload", "data/upload") and method == "POST":
        fields, files = _multipart(h, raw)
        up = files.get("file") or files.get("image")
        if not up or not up[1]:
            raise _err(400, "No image uploaded or upload error")
        name, data = up
        i = f.next_id()
        ext = name.rsplit(".", 1)[-1].lower()
        if path == "ai/goat/upload":
            rel = f"goat_studio/refs/2026/12/goat_ref_{f.user_id}_{i}_1234.{ext}"
            url = f.store_file(rel, data, "image/jpeg")
            f.uploads[url] = name
            raise _ok({"url": url, "filename": rel.rsplit("/", 1)[-1]})
        if path == "ai/petiht-pro/upload":
            if ext not in ("jpg", "jpeg", "png", "webp"):
                raise _err(400, "Invalid file type")
            rel = f"petiht_pro/2026/12/ppv_{f.user_id}_{i}_1234.{ext}"
            url = f.store_file(rel, data, "image/jpeg")
            f.uploads[url] = name
            raise _ok({"url": url, "filename": rel.rsplit("/", 1)[-1]})
        if fields.get("type") != "photos":
            raise _err(400, "bad type")
        rel = f"photos/2026/12/petiht_{i}.{ext}"
        f.store_file(rel, data, "image/jpeg")
        f.uploads[rel] = name
        raise _ok(rel)

    # ---- restore (quick post) ----
    if path == "ai/quick-post/config" and method == "GET":
        cost = f.price_bumps.pop("restore_usd", f.restore_cost_usd)
        agc = f.price_bumps.pop("restore_agc", f.restore_cost_agc)
        raise _ok({"enabled": True, "cost": cost, "cost_agc": agc, "free": cost <= 0, "ai_gen_credits": f.video_credits, "max_words": 50})
    if path == "ai/quick-post/generate" and method == "POST":
        url = str(body.get("image_url", ""))
        if not url:
            raise _err(400, "Please upload a photo first")
        if not url.startswith(f.uploads_base + f"/goat_studio/refs/") or url not in f.uploads:
            raise _err(400, "Please upload the photo again")
        if len(str(body.get("prompt", "")).split()) > 50:
            raise _err(400, "Please keep your prompt to 50 words or fewer")
        seen = body.get("price_seen")
        if seen is not None and f.restore_cost_usd > float(seen) + 0.001:
            raise _err(400, f"The price changed to ${f.restore_cost_usd:.2f}. Please check and try again.", price_changed=True, cost=f.restore_cost_usd)
        if f.video_credits < f.restore_cost_agc:
            raise _err(402, "Not enough AI credits or wallet balance")
        f.video_credits -= f.restore_cost_agc
        gid = f.next_id()
        nth = len(f.goat) + 1
        f.goat[gid] = {"polls": 0, "image": url, "fail": f.uploads.get(url) in f.fail_names or nth in f.fail_generations}
        if path in f.drop_answer_on:
            raise _Reply(0, drop=True)
        raise _ok({"generation_id": gid, "cost": f.restore_cost_usd, "cost_agc": f.restore_cost_agc,
                   "ai_gen_credits": f.video_credits, "payment_method": "vc"}, message="Image generation started")
    if path == "ai/goat/status" and method == "POST":
        g = f.goat.get(int(body.get("generation_id") or 0))
        if not g:
            raise _err(404, "Generation not found")
        g["polls"] += 1
        if g["polls"] <= f.polls_until_done:
            raise _ok({"status": "processing", "model": "quick-restore", "output_url": None, "error_message": None, "is_video": False})
        if g["fail"]:
            if not g.get("refunded"):
                g["refunded"] = True
                f.video_credits += f.restore_cost_agc
            raise _ok({"status": "failed", "model": "quick-restore", "output_url": None, "error_message": "Image generation failed. Please try again.", "is_video": False})
        out = g.get("out") or f.store_file(f"goat_studio/images/2026/12/goat_image_{f.user_id}_{body['generation_id']}.png", PNG, "image/png")
        g["out"] = out
        raise _ok({"status": "completed", "model": "goat-image-standard" if "prompt" in g else "quick-restore", "output_url": out, "error_message": None, "width": 1, "height": 1, "is_video": False, "cost": f.restore_cost_usd})

    # ---- goat studio text-to-image (goat_studio.php getGoatStudioConfig / goatStudioGenerateImage) ----
    if path == "ai/goat/config" and method == "GET":
        tiers = [
            {"id": "standard", "name": "Standard", "cost": f.image_cost_usd, "cost_agc": f.image_cost_agc},
            {"id": "quality", "name": "High quality", "cost": round(f.image_cost_usd * 2, 2), "cost_agc": f.image_cost_agc * 2},
        ]
        bump = f.price_bumps.pop("image_agc", None)
        if bump is not None:
            tiers[0]["cost_agc"] = bump
        raise _ok({"enabled": True, "ai_gen_credits": f.video_credits, "video_credits": f.video_credits, "image_tiers": tiers,
                   "aspect_ratios": ["1:1", "16:9", "9:16", "4:3", "3:4"]})
    if path == "ai/goat/generate-image" and method == "POST":
        prompt = str(body.get("prompt", "")).strip()
        if not prompt:
            raise _err(400, "Please enter a prompt")
        tier = body.get("tier") if body.get("tier") in ("standard", "quality") else "standard"
        cost = f.image_cost_agc * (2 if tier == "quality" else 1)
        if f.video_credits < cost:
            raise _err(402, "Not enough AI credits or wallet balance")
        f.video_credits -= cost
        gid = f.next_id()
        nth = len(f.goat) + 1
        f.goat[gid] = {"polls": 0, "image": "", "fail": nth in f.fail_generations, "prompt": prompt}
        f.images_made.append(dict(body))
        if path in f.drop_answer_on:
            raise _Reply(0, drop=True)
        raise _ok({"generation_id": gid, "cost": f.image_cost_usd, "cost_agc": cost, "payment_method": "vc",
                   "ai_gen_credits": f.video_credits}, message="Image generation started")

    # ---- post to feed (controller.php postAiToFeed) ----
    if path == "ai/post-to-feed" and method == "POST":
        if not f.can_publish:
            raise _err(403, "You don't have permission to publish posts")
        typ = str(body.get("type", "")).strip()
        url = str(body.get("url", "")).strip()
        if typ not in ("image", "video"):
            raise _err(500, "Invalid content type")
        if not url.startswith(("http://", "https://")):
            raise _err(500, "Invalid or missing URL")
        if url.replace(f.origin, "") not in f.files:
            raise _err(500, "Failed to download file")
        pid = f.next_id()
        prompt = str(body.get("prompt", "")).strip()
        f.posts.append({"post_id": pid, "type": typ, "url": url, "text": ("🎨 " + prompt) if prompt else f"🎨 AI Generated {typ.capitalize()}",
                        "privacy": "public", "body": dict(body)})
        if path in f.drop_answer_on:
            raise _Reply(0, drop=True)
        raise _ok({"post_id": pid, "post": {"post_id": str(pid), "privacy": "public"}})

    # ---- video kreyol (petiht pro) ----
    if path == "ai/petiht-pro/generate" and method == "POST":
        feature = body.get("feature")
        prompt = str(body.get("prompt", "")).strip()
        img = str(body.get("image_url", ""))
        if not prompt:
            raise _err(400, "Please describe the video")
        if img and not img.startswith(f.uploads_base + "/"):
            raise _err(400, "Please upload a photo first")
        if not img and feature not in ("kreyol",):
            raise _err(400, "Please upload a photo first")
        # petiht_pro.php: ref_urls only for shop/creator/dialogue/reference, each the user's own upload, at most 4 kept.
        refs = body.get("ref_urls") or []
        if not isinstance(refs, list):
            raise _err(400, "bad ref_urls")
        if feature in ("shop", "creator", "dialogue", "reference"):
            for u in refs:
                if not str(u).startswith(f.uploads_base + "/"):
                    raise _err(400, "Please upload a photo first")
        refs = list(dict.fromkeys(str(u) for u in refs))[:4] if feature in ("shop", "creator", "dialogue", "reference") else []
        d = int(body.get("duration", 5))
        d = d if d in (5, 8, 10, 15) else 5
        res = body.get("resolution", "360p") if body.get("resolution") in ("360p", "720p", "1080p") else "360p"
        cost = f.omni_cost(d, res)
        if f.video_credits < cost:
            raise _err(402, f"Not enough video credits. Cost: {cost:g}")
        f.video_credits -= cost
        gid = f.next_id()
        f.ppv[gid] = {"polls": 0, "fail": f.uploads.get(img) in f.fail_names, "prompt": prompt, "feature": feature, "image": img,
                      "duration": d, "resolution": res, "cost": cost, "created": time.strftime("%Y-%m-%d %H:%M:%S"),
                      "aspect": body.get("aspect_ratio", "9:16"), "refs": refs}
        if path in f.drop_answer_on:
            raise _Reply(0, drop=True)
        raise _ok({"generation_id": gid, "cost": cost, "video_credits_balance": f.video_credits}, message="Video generation started")
    if path == "ai/petiht-pro/status" and method == "POST":
        g = f.ppv.get(int(body.get("generation_id") or 0))
        if not g:
            raise _err(404, "Generation not found")
        raise _ok(_ppv_status(f, int(body["generation_id"]), g))
    if path == "ai/petiht-pro/gallery" and method == "POST":
        items = []
        for gid, g in sorted(f.ppv.items(), reverse=True):
            if g.get("out"):
                items.append({"id": str(gid), "status": "completed", "feature": g["feature"], "prompt": g["prompt"],
                              "image_url": g.get("image", ""), "output_video_url": g["out"], "output_url": g["out"],
                              "duration": str(g["duration"]), "aspect_ratio": g["aspect"], "resolution": g["resolution"],
                              "cost": str(g["cost"]), "created_at": g["created"]})
        raise _ok({"items": items, "has_more": False})

    # ---- story studio (Pro): analyze a photo, then the Video kreyol pipeline ----
    if path in ("ai/story-studio/analyze", "ai/story-studio/generate") and method == "POST" and not getattr(f, "is_pro", True):
        raise _Reply(403, {"status": "error", "message": "Story Studio is for Pro members only", "pro_required": True})
    if path == "ai/story-studio/analyze" and method == "POST":
        img = str(body.get("image_url", ""))
        if not img.startswith(f.uploads_base + "/"):
            raise _err(400, "Please upload a photo first")
        raise _ok({"scene": "Two people talk in front of a small shop.", "environment": "A sunny street in Jacmel.",
                   "people": [{"position": "left", "description": "A woman in a yellow dress"},
                              {"position": "right", "description": "A man with a straw hat"}]})
    if path == "ai/story-studio/generate" and method == "POST":
        img = str(body.get("image_url", ""))
        chars = body.get("characters") if isinstance(body.get("characters"), list) else []
        if not img.startswith(f.uploads_base + "/") or not chars or not str(body.get("actions", "")).strip():
            raise _err(400, "Please fill the story")
        d = int(body.get("duration", 8)); d = d if d in (5, 8, 10, 15) else 8
        res = body.get("resolution", "360p") if body.get("resolution") in ("360p", "720p", "1080p") else "360p"
        cost = f.omni_cost(d, res)
        if f.video_credits < cost:
            raise _err(402, f"Not enough video credits. Cost: {cost:g}")
        f.video_credits -= cost
        gid = f.next_id()
        f.ppv[gid] = {"polls": 0, "fail": False, "prompt": str(body.get("actions")), "feature": "story", "image": img,
                      "duration": d, "resolution": res, "cost": cost, "created": time.strftime("%Y-%m-%d %H:%M:%S"),
                      "aspect": body.get("aspect_ratio", "9:16")}
        raise _ok({"generation_id": gid, "cost": cost, "video_credits_balance": f.video_credits})

    # ---- telenovela ----
    if path.startswith("ai/telenovela/"):
        _telenovela(f, method, path[len("ai/telenovela/"):], body)

    # ---- skills ----
    if path.startswith("ai/skills/"):
        _skills(f, method, path[len("ai/skills/"):], q, h, body)


RESERVED = {"admin", "petiht", "support"}


def _auth_err(status: int, message: str, code: str, **extra: Any) -> _Reply:
    """An AuthException as apis/php/index.php sends it: message, error_code and extra."""
    return _err(status, message, error_code=code, **extra)


def _signup(f: FakePetiht, path: str, h: dict, b: dict) -> None:
    if f.signup_reply is not None and path == "auth/signup":
        raise f.signup_reply  # a set answer, as the live bridge sends it (429, its own 400, a non-JSON page)
    if f.bridge_signup_closed:
        raise _auth_err(404, "This endpoint is not available to Petiht Studio.", "NOT_FOUND")
    if path == "auth/signup":
        uname = str(b.get("username", "")).strip()
        email = str(b.get("email", "")).strip()
        pw = b.get("password")
        if not re.fullmatch(r"[a-z0-9_.]{3,}", uname):
            raise _auth_err(400, "Please enter a valid username (a-z0-9_.) with minimum 3 characters long", "username_invalid")
        if uname in RESERVED:
            raise _auth_err(400, f"You can't use {uname} as username", "username_reserved")
        taken = {f.username, *(a["username"] for a in f.signups)}
        if uname in taken:
            raise _auth_err(400, f"Sorry, it looks like {uname} belongs to an existing account", "username_taken")
        if not email:
            raise _auth_err(400, "Please enter your email address", "email_required")
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
            raise _auth_err(400, "Please enter a valid email address", "email_invalid")
        if email in {"manmanjo@example.com", *(a["email"] for a in f.signups)}:
            raise _auth_err(400, f"Sorry, it looks like {email} belongs to an existing account", "email_taken")
        if f.max_accounts and len(f.signups) >= f.max_accounts:
            raise _auth_err(429, "You have reached the maximum number of account for your IP", "max_accounts")
        if not isinstance(pw, str) or len(pw) < 6:
            raise _auth_err(400, "Your password must be at least 6 characters long. Please try another", "password_too_short")
        if len(pw) > 64:
            raise _auth_err(400, "Your password must be less than 64 characters long. Please try another", "password_too_long")
        if "password_confirm" in b and str(b["password_confirm"]) != pw:
            raise _auth_err(400, "Your passwords do not match", "password_mismatch")
        uid = 1000 + len(f.signups)
        tok = secrets.token_hex(16)
        f.tokens.add(tok)
        acc = {"user_id": uid, "username": uname, "email": email, "token": tok, "activated": not f.activation_required,
               "first_name": str(b.get("first_name") or uname), "last_name": str(b.get("last_name") or "")}
        f.signups.append(acc)
        if f.activation_required:
            f.activation_emails.append(f.activation_code)
        raise _ok({"token": tok, "user": {"user_id": str(uid), "user_name": uname, "user_email": email,
                                          "user_firstname": acc["first_name"], "user_lastname": acc["last_name"],
                                          "user_activated": "1" if acc["activated"] else "0"}})
    acc = next((a for a in f.signups if a["token"] == h.get("x-auth-token")), None)
    if acc is None:
        raise _err(401, "You are not logged in")
    if path == "auth/activation":
        if acc["activated"]:
            raise _ok()
        if str(b.get("code", "")) != f.activation_code:
            raise _err(400, "Invalid verification code")
        acc["activated"] = True
        raise _ok()
    f.activation_code = str(int(f.activation_code) + 1)
    f.activation_emails.append(f.activation_code)
    raise _ok()


def _ppv_status(f: FakePetiht, gid: int, g: dict) -> dict:
    g["polls"] += 1
    if g["polls"] <= f.polls_until_done:
        return {"status": "processing"}
    if g["fail"]:
        if not g.get("refunded"):
            g["refunded"] = True
            f.video_credits += g["cost"]
        return {"status": "failed", "error_message": "Generation failed"}
    if not g.get("out"):
        g["out"] = f.store_file(f"petiht_pro/videos/2026/12/ppv_out_{gid}.mp4", MP4, "video/mp4")
    return {"status": "completed", "output_url": g["out"], "cost": g["cost"]}


def _tag(name: str) -> str:
    return "@" + re.sub(r"[^\w]", "", name)[:24]


def _telenovela(f: FakePetiht, method: str, action: str, b: dict) -> None:
    if action == "config" and method == "GET":
        by = {str(d): {r: f.omni_cost(d, r) for r in ("360p", "720p", "1080p")} for d in (5, 8, 10, 15)}
        bump = f.price_bumps.pop("omni", None)
        if bump:
            d, r, v = bump
            by[str(d)][r] = v
        raise _ok({"duration": 15, "costs": by["15"], "durations": [5, 8, 10, 15], "default_duration": 10,
                   "costs_by_duration": by, "max_speech_words_by_duration": {"5": 14, "8": 22, "10": 27, "15": 40},
                   "max_characters": 8, "max_cast_per_episode": 4, "max_speech_words": 40, "video_credits": f.video_credits})
    if action == "series-list" and method == "GET":
        out = []
        for sid, s in sorted(f.series.items(), reverse=True):
            chars = [c for c in f.chars.values() if c["series_id"] == sid]
            eps = [e for e in f.episodes.values() if e["series_id"] == sid]
            out.append({"id": sid, "title": s["title"], "setting": s["setting"], "episode_count": len(eps),
                        "character_count": len(chars), "cover_url": chars[0]["photo_url"] if chars else "",
                        "last_status": eps[-1]["status"] if eps else "", "updated_at": "2026-12-03 10:00:00"})
        raise _ok(out)
    if method != "POST":
        raise _err(404, "Not found")
    if action == "series-save":
        title = str(b.get("title", "")).strip()[:120]
        if not title:
            raise _err(400, "Give your series a title")
        sid = int(b.get("id") or 0) or f.next_id()
        f.series[sid] = {"title": title, "setting": str(b.get("setting", ""))[:600]}
        raise _ok({"id": sid, "title": title, "setting": f.series[sid]["setting"]})
    if action == "series-get":
        sid = int(b.get("id") or 0)
        if sid not in f.series:
            raise _err(404, "Series not found")
        raise _ok({"series": {"id": sid, **f.series[sid]},
                   "characters": [_char_out(c) for c in f.chars.values() if c["series_id"] == sid],
                   "episodes": [_ep_out(f, e) for e in f.episodes.values() if e["series_id"] == sid]})
    if action == "series-delete" and method == "POST":
        f.series.pop(int(b.get("id") or 0), None)
        raise _ok({"deleted": True})
    if action == "character-delete" and method == "POST":
        raise _ok({"deleted": True})
    if action == "character-describe":
        photo = str(b.get("photo_url", ""))
        if f"/ppv_{f.user_id}_" not in photo:
            raise _err(400, "Please upload a photo first")
        raise _ok({"description": "A woman in her sixties with short grey hair, a blue dress and a warm smile."})
    if action == "character-save":
        sid = int(b.get("series_id") or 0)
        if sid not in f.series:
            raise _err(404, "Series not found")
        name = str(b.get("name", "")).strip()
        if len(_tag(name)) < 3:
            raise _err(400, "Give the character a name (letters or numbers)")
        photo = str(b.get("photo_url", ""))
        if f"/ppv_{f.user_id}_" not in photo:
            raise _err(400, "Please upload a photo first")
        if not str(b.get("description", "")).strip():
            raise _err(400, "Describe the character")
        cid = int(b.get("id") or 0) or f.next_id()
        f.chars[cid] = {"id": cid, "series_id": sid, "name": name, "tag": _tag(name), "photo_url": photo,
                        "description": b.get("description", ""), "voice": b.get("voice", ""), "personality": b.get("personality", "")}
        raise _ok(_char_out(f.chars[cid]))
    if action == "episode-new":
        sid = int(b.get("series_id") or 0)
        if sid not in f.series:
            raise _err(404, "Series not found")
        for e in f.episodes.values():
            if e["series_id"] == sid and e["status"] in ("draft", "written", "failed"):
                raise _ok(_ep_out(f, e))
        eid = f.next_id()
        num = 1 + len([e for e in f.episodes.values() if e["series_id"] == sid])
        f.episodes[eid] = {"id": eid, "series_id": sid, "number": num, "status": "draft", "idea": "", "title": "",
                           "scene": "", "lines": [], "summary": "", "generation_id": None, "video_url": "", "error_message": ""}
        raise _ok(_ep_out(f, f.episodes[eid]))
    ep = f.episodes.get(int(b.get("id") or 0))
    if not ep:
        raise _err(404, "Episode not found")
    if action == "episode-save":
        for k in ("idea", "title", "scene"):
            if k in b:
                ep[k] = str(b[k])
        if "lines" in b and isinstance(b["lines"], list):
            ep["lines"] = b["lines"]
        if ep["status"] == "draft" and ep["scene"]:
            ep["status"] = "written"
        raise _ok(_ep_out(f, ep))
    if action == "episode-write":
        idea = str(b.get("idea", ep["idea"])).strip()
        chars = [c for c in f.chars.values() if c["series_id"] == ep["series_id"]]
        if not chars:
            raise _err(400, "Add a character first")
        if not idea:
            raise _err(400, "Write what happens in this episode")
        tags = re.findall(r"@[\w]+", idea)
        known = {c["tag"].lower() for c in chars}
        bad = [t for t in tags if t.lower() not in known]
        if bad:
            raise _err(400, f"{bad[0]} is not in your cast")
        if not tags:
            raise _err(400, "Tag at least one character, like @Name")
        cast = list(dict.fromkeys(t.lower() for t in tags))
        if len(cast) > 4:  # TN_MAX_CAST_PER_EPISODE
            raise _err(400, "Use up to 4 characters in one episode")
        if f.write_varies:
            by_tag = {c["tag"].lower(): c["tag"] for c in chars}
            spoken = [by_tag[x] for x in cast[:2]]
            ep.update(idea=idea, title=" ".join(re.sub(r"[@.,:;]", "", idea).split()[:4]), scene=f"Jacmel. {idea[:160]}",
                      lines=[{"tag": s, "line": "Bonjou! Kijan ou ye jodi a?"} for s in spoken], status="written",
                      summary=idea[:80])
        else:
            ep.update(idea=idea, title="Lakay Grann", scene=f"At the market in Jacmel, {tags[0]} sells mangoes.",
                      lines=[{"tag": tags[0], "line": "Bonjou! Mango dous, vin goute!"}], status="written",
                      summary="Grann opens her stall.")
        raise _ok(_ep_out(f, ep))
    if action == "episode-generate":
        # telenovela.php: scene and lines from the body (_tnIn) override the saved ones.
        if isinstance(b.get("scene"), str) and b["scene"].strip():
            ep["scene"] = b["scene"].strip()
        if isinstance(b.get("lines"), list):
            ep["lines"] = b["lines"]
        if not ep["scene"]:
            raise _err(400, "Write the episode first")
        d = int(b.get("duration", 15))
        if d not in (5, 8, 10, 15):
            raise _err(400, "Choose a valid video length")
        res = b.get("resolution", "720p")
        cost = f.omni_cost(d, res)
        if f.video_credits < cost:
            raise _err(402, f"Not enough video credits. Cost: {cost:g}")
        f.video_credits -= cost
        gid = f.next_id()
        f.ppv[gid] = {"polls": 0, "fail": False, "prompt": ep["scene"], "feature": "reference", "duration": d,
                      "resolution": res, "cost": cost, "created": time.strftime("%Y-%m-%d %H:%M:%S"), "aspect": b.get("aspect_ratio", "9:16")}
        ep.update(status="generating", generation_id=gid, video_url="")
        if "ai/telenovela/episode-generate" in f.drop_answer_on:  # charged and started, the answer is lost
            raise _Reply(0, drop=True)
        raise _ok({"generation_id": gid, "cost": cost, "video_credits_balance": f.video_credits, "episode": _ep_out(f, ep)},
                  message="Video generation started")
    if action == "episode-status":
        if ep["status"] == "generating":
            st = _ppv_status(f, ep["generation_id"], f.ppv[ep["generation_id"]])
            if st["status"] == "completed":
                ep.update(status="done", video_url=st["output_url"])
            elif st["status"] == "failed":
                ep.update(status="failed", error_message=st["error_message"])
        raise _ok(_ep_out(f, ep))
    raise _err(404, "Not found")


def _char_out(c: dict) -> dict:
    return {k: c[k] for k in ("id", "name", "tag", "photo_url", "description", "voice", "personality")}


def _ep_out(f: FakePetiht, e: dict) -> dict:
    return {"id": e["id"], "series_id": e["series_id"], "number": e["number"], "status": e["status"], "idea": e["idea"],
            "title": e["title"], "scene": e["scene"], "lines": e["lines"], "summary": e["summary"],
            "generation_id": e["generation_id"], "video_url": e["video_url"], "error_message": e["error_message"],
            "updated_at": "2026-12-03 10:00:00"}


def _skills(f: FakePetiht, method: str, action: str, q: dict, h: dict, b: dict) -> None:
    build = h.get("x-app-build", "")
    if action == "catalog" and method == "GET":
        skills = f.skills if build.isdigit() and int(build) > 0 else []
        raise _ok({"skills": skills, "balance": f.video_credits, "input_types": ["image", "text", "choice", "date"]})
    if action == "run" and method == "POST":
        sk = next((s for s in f.skills if s["slug"] == b.get("slug")), None)
        if not sk or not build.isdigit():
            raise _err(404, "This style is not available. Update the app to use it.")
        crid = str(b.get("client_request_id", ""))
        if not re.fullmatch(r"[A-Za-z0-9_-]{8,64}", crid):
            raise _err(400, "Please update the app and try again")
        for r in f.runs.values():
            if r["crid"] == crid:
                raise _ok({"run": _run_out(r), "balance": f.video_credits})
        inputs = b.get("inputs") or {}
        photo = inputs.get("photo", "")
        if not re.fullmatch(r"photos/\d{4}/\d{2}/[A-Za-z0-9._-]+\.(jpe?g|png|webp)", str(photo)):
            raise _err(400, "Add a photo to continue")
        if inputs.get("backdrop") not in ("white", "blue"):
            raise _err(400, "Choose an option to continue")
        cost = sk["cost_credits"]
        if f.video_credits < cost:
            raise _err(402, f"Not enough video credits. Cost: {cost:g}")
        f.video_credits -= cost
        rid = f.next_id()
        f.runs[rid] = {"run_id": rid, "crid": crid, "slug": sk["slug"], "title": sk["title"], "status": "running",
                       "outputs": [], "cost": cost, "polls": 0, "created_at": time.strftime("%Y-%m-%d %H:%M:%S")}
        raise _ok({"run": _run_out(f.runs[rid]), "balance": f.video_credits})
    if action == "status" and method == "GET":
        r = f.runs.get(int((q.get("run_id") or ["0"])[0]))
        if not r:
            raise _err(404, "Not found")
        r["polls"] += 1
        if r["polls"] > f.polls_until_done and r["status"] == "running":
            r["status"] = "done"
            r["outputs"] = [{"url": f.store_file(f"ai_images/2026/12/skill_{f.user_id}_{r['run_id']}.png", PNG, "image/png"), "label": ""}]
        raise _ok({"run": _run_out(r)})
    if action == "gallery" and method == "GET":
        runs = [_run_out(r) for r in sorted(f.runs.values(), key=lambda r: -r["run_id"]) if r["status"] == "done"]
        raise _ok({"runs": runs, "next_offset": 20}, has_more=False)
    raise _err(404, "Not found")


def _run_out(r: dict) -> dict:
    return {"run_id": r["run_id"], "slug": r["slug"], "kind": "image", "title": r["title"], "status": r["status"],
            "outputs": [{"url": o["url"], "type": "image", "label": o["label"]} for o in r["outputs"]], "expected": 1,
            "cost_credits": r["cost"], "refunded": False, "error": "", "created_at": r["created_at"]}
