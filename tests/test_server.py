"""R2, R3.3: the HTTP backend over a real loopback socket, with gateway-style signatures."""
import base64
import hashlib
import hmac
import json
import logging
import re
import threading
import time
import urllib.error
import urllib.request

import pytest

import server
from conftest import API_KEY, API_SECRET, PASSWORD, USERNAME
from studio.service import Studio
from test_jobs import JPEG

PROXY_SECRET = "test-proxy-secret"


def sign_v1(method, target, body=b"", secret=PROXY_SECRET, ts=None):
    ts = str(int(time.time()) if ts is None else ts)
    msg = f"{ts}:{method}:{target}:{hashlib.sha256(body).hexdigest()}"
    return f"{ts}:{hmac.new(secret.encode(), msg.encode(), hashlib.sha256).hexdigest()}"


@pytest.fixture()
def app(tmp_path, monkeypatch, fake):
    monkeypatch.setenv("KIROCREW_PROXY_SECRET", PROXY_SECRET)
    monkeypatch.setenv("PETIHT_STUDIO_NO_OPEN", "1")
    st = Studio(tmp_path / "data", poll_scale=0.0)
    httpd = server.Server(("127.0.0.1", 0), server.make_handler(st))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{httpd.server_address[1]}", st
    httpd.shutdown()
    httpd.server_close()
    st.close()


def call(base, method, path, body=None, signed=True, secret=PROXY_SECRET, raw_answer=False):
    raw = json.dumps(body).encode() if body is not None else b""
    req = urllib.request.Request(base + path, data=raw if method == "POST" else None, method=method)
    req.add_header("Content-Type", "application/json")
    if signed:
        req.add_header("X-KiroCrew-Proxy", sign_v1(method, path, raw, secret))
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            data = r.read()
            return r.status, (data if raw_answer else json.loads(data)), r.headers
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read()), e.headers


def concrete(rx):
    out = (rx.replace(server.MID, "pp-1").replace(server.PID, "pl-0123456789abcdef").replace(server.DID, "dr-0123456789abcdef")
             .replace(server.SID, "sc-0123456789abcdef").replace(server.AID, "ar-0123456789abcdef").replace(server.RID, "rm-0123456789abcdef")
             .replace("(?P<n>\\d{1,2})", "0").replace("(?P<n>\\d{1,3})", "0")
             .replace("(?P<id>[a-z0-9][a-z0-9_-]{5,63})", "cr-0123456789abcdef")
              .replace("(?P<action>series-get|series-save|series-delete|character-save|character-delete|episode-new|episode-save)", "series-get"))
    assert "(" not in out and "\\" not in out, f"route pattern not made concrete: {out}"
    return out


def test_health_is_the_only_unsigned_route(app):
    base, _ = app
    status, h, _ = call(base, "GET", "/health", signed=False)
    assert status == 200 and h["app"] == "petiht-studio"
    assert server.UNSIGNED == {"/health"}


@pytest.mark.parametrize("method,rx", [(m, rx) for m, rx, _, _ in server.ROUTES if rx != "/health"])
def test_every_other_route_needs_the_gateway_signature(app, fake, method, rx):
    base, _ = app
    path = concrete(rx)
    body = {} if method == "POST" else None
    before = len(fake.requests)
    assert call(base, method, path, body, signed=False)[0] == 401
    assert call(base, method, path, body, secret="wrong")[0] == 401
    raw = json.dumps(body).encode() if body is not None else b""
    stale = urllib.request.Request(base + path, data=raw if method == "POST" else None, method=method,
                                   headers={"X-KiroCrew-Proxy": sign_v1(method, path, raw, ts=int(time.time()) - 120)})
    with pytest.raises(urllib.error.HTTPError) as e:
        urllib.request.urlopen(stale, timeout=10)
    assert e.value.code == 401
    assert len(fake.requests) == before  # refused before any work


def test_signature_covers_the_body(app):
    base, _ = app
    other = json.dumps({"text": "a different body"}).encode()
    req = urllib.request.Request(base + "/api/route", data=json.dumps({"text": "video"}).encode(), method="POST",
                                 headers={"X-KiroCrew-Proxy": sign_v1("POST", "/api/route", other), "Content-Type": "application/json"})
    with pytest.raises(urllib.error.HTTPError) as e:
        urllib.request.urlopen(req, timeout=10)
    assert e.value.code == 401


def test_full_flow_and_no_secret_ever_leaves(app, fake, caplog):
    caplog.set_level(logging.DEBUG)
    base, st = app
    seen = []

    def c(method, path, body=None, **kw):
        out = call(base, method, path, body, **kw)
        seen.append(json.dumps(out[1]) if not isinstance(out[1], bytes) else "")
        return out

    s, out, _ = c("GET", "/api/status")
    assert s == 200 and out["configured"] is True and out["mode"] == "account"  # the bridge by default
    s, out, _ = c("POST", "/api/settings", {"baseUrl": "https://petiht.com/apis/php"})
    assert s == 200 and out["configured"] is False and out["mode"] == "key"
    s, out, _ = c("GET", "/api/credits")
    assert (s, out["code"]) == (409, "NOT_CONFIGURED")
    s, out, _ = c("POST", "/api/settings", {"baseUrl": fake.base_url, "apiKey": API_KEY, "apiSecret": API_SECRET})
    assert s == 200 and out["configured"] is True and out["signedIn"] is False
    s, out, _ = c("POST", "/api/signin", {"usernameEmail": USERNAME, "password": "nope"})
    assert (s, out["code"]) == (502, "PETIHT_ERROR") and out["error"] == "The password you entered is incorrect"
    s, out, _ = c("POST", "/api/signin", {"usernameEmail": USERNAME, "password": PASSWORD})
    assert s == 200 and out["signedIn"] and out["username"] == USERNAME
    assert c("GET", "/api/credits")[1]["videoCredits"] == 500.0
    assert c("POST", "/api/route", {"text": "restore grandma's photo"})[1]["tool"] == "restore"
    photo = c("POST", "/api/photos", {"name": "grann.jpg", "dataBase64": base64.b64encode(JPEG).decode()})[1]
    q = c("POST", "/api/quote", {"tool": "restore"})[1]
    assert q["credits"] == 21.0 and q["usd"] == 0.21
    s, out, _ = c("POST", "/api/jobs", {"tool": "restore", "spec": {"photoId": photo["photoId"]}})
    assert (s, out["code"]) == (409, "CONFIRM_PRICE_REQUIRED") and out["extra"]["price"] == 21.0
    s, out, _ = c("POST", "/api/jobs", {"tool": "restore", "spec": {"photoId": photo["photoId"]}, "confirmPrice": 21})
    assert s == 200
    jid = out["job"]["id"]
    for _ in range(200):
        j = c("GET", f"/api/jobs/{jid}")[1]["job"]
        if not j["active"]:
            break
        time.sleep(0.02)
    assert j["state"] == "done"
    items = c("GET", "/api/creations?filter=photos")[1]["items"]
    assert items and items[0]["hasLocal"]
    s, media, h = c("GET", f"/api/creations/{items[0]['id']}/file", raw_answer=True)
    assert s == 200 and h["Content-Type"] == "image/png" and media.startswith(b"\x89PNG")
    assert c("POST", "/api/creations/open-folder", {})[1] == {"opened": True}
    assert c("POST", f"/api/creations/{items[0]['id']}/delete-local", {})[1]["item"]["hasLocal"] is False
    assert c("POST", "/api/brandkit", {"name": "Boutik", "colors": ["#D21034"]})[1]["suffix"].startswith("Brand: Boutik.")
    assert c("GET", "/api/skills")[1]["skills"][0]["slug"] == "studio-portrait"
    assert len(c("GET", "/api/skills")[1]["skills"]) == 1  # the skill with an unsupported input type is hidden
    assert "costs_by_duration" in c("GET", "/api/telenovela/config")[1]
    s, out, _ = c("POST", "/api/telenovela/series-save", {"title": "Lakay"})
    assert out["series"]["title"] == "Lakay"
    assert c("POST", "/api/signout", {})[1]["signedIn"] is False

    token_values = [t for t in fake.tokens] + [r.headers.get("x-auth-token", "") for r in fake.requests]
    secrets_ = [API_KEY, API_SECRET, PASSWORD] + [t for t in token_values if t]
    logs = "\n".join(r.getMessage() for r in caplog.records)
    for s_ in secrets_:
        assert all(s_ not in text for text in seen), "a secret reached the page"
        assert s_ not in logs, "a secret reached the logs"
    for p in (st.store.root / "jobs").glob("*.json"):
        text = p.read_text(encoding="utf-8")
        assert all(s_ not in text for s_ in secrets_)


def test_media_routes(app, fake):
    from test_media import local_photo, ppv_item, skill_run

    base, st = app
    st.account.save_settings(baseUrl=fake.base_url, apiKey=API_KEY, apiSecret=API_SECRET)
    st.account.sign_in(USERNAME, PASSWORD)
    cid, path = local_photo(st)
    s, body, h = call(base, "GET", f"/api/media/{cid}/thumb", raw_answer=True)
    assert s == 200 and h["Content-Type"] == "image/jpeg" and body[:3] == b"\xff\xd8\xff"
    s, body, h = call(base, "GET", f"/api/media/{cid}/full", raw_answer=True)
    assert s == 200 and h["Content-Type"] == "image/png" and body == path.read_bytes()
    assert int(h["Content-Length"]) == len(body)
    mid = ppv_item(fake, poster=False)
    s, out, _ = call(base, "GET", f"/api/media/{mid}/thumb")
    assert (s, out["code"]) == (404, "NO_POSTER")
    sk, _ = skill_run(fake)
    fake.media_delay = 0.5
    st.media.wait = 0.05
    s, out, _ = call(base, "GET", f"/api/media/{sk}/full")
    assert (s, out["code"]) == (202, "MEDIA_PREPARING")
    time.sleep(0.8)
    s, body, h = call(base, "GET", f"/api/media/{sk}/full", raw_answer=True)
    assert s == 200 and h["Content-Type"] == "image/png"
    assert call(base, "GET", "/api/media/..%2Fcredentials/full")[0] == 404
    # Keep a copy accepts the short Petiht ids.
    s, out, _ = call(base, "POST", f"/api/creations/{mid}/download", {})
    assert s == 200 and out["item"]["hasLocal"]


def test_content_crew_routes(app, fake):
    base, st = app
    st.account.save_settings(baseUrl=fake.base_url, apiKey=API_KEY, apiSecret=API_SECRET)
    st.account.sign_in(USERNAME, PASSWORD)
    s, out, _ = call(base, "POST", "/api/plans", {"request": "2 photos for Boutik Lakay"})
    assert s == 200
    pid = out["plan"]["id"]
    assert [i["tool"] for i in out["plan"]["items"]] == ["photo", "photo"]
    assert call(base, "POST", f"/api/plans/{pid}/items/1", {"prompt": "A blue hat"})[1]["plan"]["items"][1]["prompt"] == "A blue hat"
    q = call(base, "POST", f"/api/plans/{pid}/quote", {})[1]
    assert q["total"] == 16.0
    s, out, _ = call(base, "POST", f"/api/plans/{pid}/make", {})
    assert (s, out["code"], out["extra"]["total"]) == (409, "CONFIRM_TOTAL_REQUIRED", 16.0)
    assert call(base, "POST", f"/api/plans/{pid}/make", {"confirmTotal": 15})[1]["code"] == "PRICE_CHANGED"
    assert call(base, "POST", f"/api/plans/{pid}/make", {"confirmTotal": 16})[0] == 200
    for _ in range(300):
        drafts = call(base, "GET", "/api/drafts")[1]["drafts"]
        if len(drafts) == 2:
            break
        time.sleep(0.03)
    assert len(drafts) == 2
    did = drafts[0]["id"]
    s, out, _ = call(base, "POST", f"/api/drafts/{did}/post", {"confirm": True})
    assert (s, out["code"]) == (409, "NOT_PREVIEWED") and fake.posts == []
    assert call(base, "POST", f"/api/drafts/{did}/preview", {})[1]["draft"]["previewed"] is True
    s, out, _ = call(base, "POST", f"/api/drafts/{did}/post", {})
    assert (s, out["code"]) == (409, "CONFIRM_POST_REQUIRED") and fake.posts == []
    s, out, _ = call(base, "POST", f"/api/drafts/{did}/post", {"confirm": True})
    assert s == 200 and out["draft"]["status"] == "posted" and len(fake.posts) == 1
    assert call(base, "POST", f"/api/drafts/{drafts[1]['id']}/delete", {})[1]["deleted"] is True


def test_schedule_routes(app, fake):
    base, st = app
    st.account.save_settings(baseUrl=fake.base_url, apiKey=API_KEY, apiSecret=API_SECRET)
    st.account.sign_in(USERNAME, PASSWORD)
    sched = {"name": "Monday promo", "tool": "video", "prompt": "A promo video for {brand}", "days": ["mon"], "time": "08:00",
             "tz": "America/Port-au-Prince", "duration": 10, "capRun": 60, "capWeek": 120}
    q = call(base, "POST", "/api/schedules/quote", {"schedule": sched})[1]
    assert q["credits"] == 57.0
    s, out, _ = call(base, "POST", "/api/schedules", {"schedule": sched})
    assert (s, out["code"], out["extra"]["price"]) == (409, "CONFIRM_PRICE_REQUIRED", 57.0)
    s, out, _ = call(base, "POST", "/api/schedules", {"schedule": {**sched, "capRun": 50}, "confirmPrice": 57})
    assert (s, out["code"]) == (422, "CAP_TOO_LOW")
    s, out, _ = call(base, "POST", "/api/schedules", {"schedule": sched, "confirmPrice": 57})
    assert s == 200 and out["schedule"]["nextRun"][-6:] in ("-05:00", "-04:00")  # 08:00 in Port-au-Prince
    sid = out["schedule"]["id"]
    assert call(base, "POST", f"/api/schedules/{sid}", {"changes": {"paused": True}})[1]["schedule"]["paused"] is True
    listed = call(base, "GET", "/api/schedules")[1]
    assert [x["id"] for x in listed["schedules"]] == [sid] and listed["lastCheck"] is None
    assert call(base, "POST", f"/api/schedules/{sid}/quote", {})[1]["credits"] == 57.0
    fake.omni["360p"][10] = 70.0
    s, out, _ = call(base, "POST", f"/api/schedules/{sid}/run", {"confirmPrice": 70})
    assert (s, out["code"], out["extra"]["which"]) == (409, "OVER_CAP", "run")
    fake.omni["360p"][10] = 57.0
    s, out, _ = call(base, "POST", f"/api/schedules/{sid}/run", {"confirmPrice": 57})
    assert s == 200 and out["schedule"]["runs"][0]["state"] == "making" and out["schedule"]["spentWeek"] == 57.0
    for _ in range(300):  # the job sends its paid call in the background
        if fake.calls("ai/petiht-pro/generate"):
            break
        time.sleep(0.03)
    assert len(fake.calls("ai/petiht-pro/generate")) == 1
    assert call(base, "POST", f"/api/schedules/{sid}/delete", {})[1]["deleted"] is True


def test_archive_routes(app, fake):
    from test_jobs import JPEG

    base, st = app
    st.account.save_settings(baseUrl=fake.base_url, apiKey=API_KEY, apiSecret=API_SECRET)
    st.account.sign_in(USERNAME, PASSWORD)
    ids = [st.store.save_photo(f"g{i}.jpg", JPEG)["photoId"] for i in range(2)]
    s, out, _ = call(base, "POST", "/api/archives", {"name": "Fanmi", "items": [{"photoId": p, "relPath": f"Fanmi/{i}.jpg"} for i, p in enumerate(ids)]})
    assert s == 200 and out["archive"]["counts"]["total"] == 2
    aid = out["archive"]["id"]
    assert call(base, "POST", f"/api/archives/{aid}/quote", {})[1]["total"] == 42.0
    s, out, _ = call(base, "POST", f"/api/archives/{aid}/start", {})
    assert (s, out["code"]) == (409, "CONFIRM_TOTAL_REQUIRED")
    assert call(base, "POST", f"/api/archives/{aid}/start", {"confirmTotal": 42})[0] == 200
    for _ in range(300):
        a = call(base, "GET", f"/api/archives/{aid}")[1]["archive"]
        if a["status"] == "done":
            break
        time.sleep(0.03)
    assert a["status"] == "done"
    s, raw, h = call(base, "GET", f"/api/archives/{aid}/items/0/before", raw_answer=True)
    assert s == 200 and raw == JPEG
    assert call(base, "POST", f"/api/archives/{aid}/memory/quote", {"items": [0, 1]})[1]["credits"] == 57.0
    s, out, _ = call(base, "POST", f"/api/archives/{aid}/memory", {"items": [0, 1]})
    assert (s, out["code"]) == (409, "CONFIRM_PRICE_REQUIRED")
    s, out, _ = call(base, "POST", f"/api/archives/{aid}/share", {"title": "Fanmi", "items": [{"n": 1, "caption": "Granpè"}]})
    assert s == 200 and out["share"]["count"] == 1 and out["share"]["artifactError"]["code"] == "GATEWAY_UNAVAILABLE"
    s, raw, h = call(base, "GET", f"/api/archives/{aid}/share/file", raw_answer=True)
    assert s == 200 and b"Granp\xc3\xa8" in raw and raw.startswith(b"<!doctype html>")
    assert call(base, "POST", f"/api/archives/{aid}/delete", {})[1]["deleted"] is True


def test_room_routes(app, fake):
    from test_room import series

    base, st = app
    st.account.save_settings(baseUrl=fake.base_url, apiKey=API_KEY, apiSecret=API_SECRET)
    st.account.sign_in(USERNAME, PASSWORD)
    fake.write_varies = True
    sid = series(st, names=("Grann", "TiJan"))
    s, out, _ = call(base, "POST", "/api/rooms", {"seriesId": sid, "duration": 5, "resolution": "360p"})
    assert s == 200 and len(out["room"]["outlines"]) == 10
    rid = out["room"]["id"]
    assert call(base, "POST", f"/api/rooms/{rid}/outlines/1", {"title": "Mango"})[1]["room"]["outlines"][0]["title"] == "Mango"
    assert call(base, "POST", f"/api/rooms/{rid}/check", {})[1]["issues"] == []
    assert call(base, "POST", f"/api/rooms/{rid}/write", {"episodes": [1]})[0] == 200
    for _ in range(300):
        room = call(base, "GET", f"/api/rooms/{rid}")[1]["room"]
        if room["outlines"][0]["status"] == "written":
            break
        time.sleep(0.03)
    assert room["outlines"][0]["status"] == "written"
    assert call(base, "POST", f"/api/rooms/{rid}/season/quote", {})[1] == {"count": 1, "unit": 41.0, "total": 41.0,
                                                                         "label": "1 × Petiht's price for one 5 s 360p episode"}
    s, out, _ = call(base, "POST", f"/api/rooms/{rid}/season/make", {})
    assert (s, out["code"]) == (409, "CONFIRM_TOTAL_REQUIRED")
    s, out, _ = call(base, "POST", f"/api/rooms/{rid}/page", {"parts": ["bible", "scripts"]})
    assert s == 200 and out["page"]["parts"] == ["bible", "scripts"]
    s, raw, _ = call(base, "GET", f"/api/rooms/{rid}/page/file", raw_answer=True)
    assert s == 200 and raw.startswith(b"<!doctype html>") and b"@Grann" in raw
    assert call(base, "POST", f"/api/rooms/{rid}/delete", {})[1]["deleted"] is True


def test_signup_routes(app, fake, caplog):
    caplog.set_level(logging.DEBUG)
    base, st = app
    st.account.save_settings(baseUrl=fake.base_url, apiKey=API_KEY, apiSecret=API_SECRET)
    fake.activation_required = True
    pw = "Kreyol-Nouvo-2026!"
    f = {"username": "tijan", "email": "tijan@example.com", "password": pw, "passwordConfirm": pw, "terms": True}
    for path in ("/api/signup", "/api/signup/activate", "/api/signup/resend"):
        assert call(base, "POST", path, {}, signed=False)[0] == 401  # the gateway signature first
    s, out, _ = call(base, "POST", "/api/signup", {**f, "terms": False})
    assert (s, out["code"], out["extra"]) == (400, "BAD_REQUEST", {"field": "terms"}) and fake.calls("auth/signup") == []
    s, out, _ = call(base, "POST", "/api/signup", {**f, "username": "manmanjo"})
    assert (s, out["code"], out["extra"]["field"]) == (422, "SIGNUP_REFUSED", "username") and "belongs to an existing account" in out["error"]
    s, out, _ = call(base, "POST", "/api/signup", f)
    assert s == 200 and out["activation"] == {"needed": True} and out["activationPending"] and not out["signedIn"]
    s, out, _ = call(base, "POST", "/api/signup/activate", {"code": "111111"})
    assert (s, out["code"], out["extra"]) == (422, "ACTIVATION_REFUSED", {"field": "code"})
    assert call(base, "POST", "/api/signup/resend", {})[1]["resent"] is True
    s, out, _ = call(base, "POST", "/api/signup/activate", {"code": fake.activation_code})
    assert s == 200 and out["signedIn"] and out["username"] == "tijan" and out["welcome"]
    assert call(base, "GET", "/api/credits")[1]["videoCredits"] == fake.video_credits
    fake.bridge_signup_closed = True
    st.account.sign_out()
    s, out, _ = call(base, "POST", "/api/signup", {**f, "username": "manno", "email": "m@example.com"})
    assert (s, out["code"], out["error"]) == (502, "TRY_AGAIN", "Try again in a moment.")
    assert pw not in caplog.text


def test_body_caps_and_bad_json(app):
    base, _ = app
    big = {"text": "x" * (server.MAX_JSON + 10)}
    assert call(base, "POST", "/api/route", big)[0] == 413
    assert call(base, "POST", "/api/route", ["not", "an", "object"])[1]["code"] == "BAD_REQUEST"
    assert call(base, "GET", "/api/nothing")[0] == 404
    assert call(base, "GET", "/api/jobs/job-doesnotexist00")[1]["code"] == "NOT_FOUND"


def test_route_table_paths_are_api_only():
    for m, rx, _, _ in server.ROUTES:
        assert m in ("GET", "POST")
        assert rx == "/health" or rx.startswith("/api/"), rx
        assert not re.search(r"\.\.", rx)
