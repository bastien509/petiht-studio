"""family-archive FA5, rules 13 and 14: the share page holds only what was chosen; the secret goes only to a proven loopback gateway."""
import hashlib
import hmac
import json
import re
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest
from conftest import API_SECRET, PASSWORD, USERNAME
from studio.gateway import Gateway
from studio.petiht import PetihtError
from test_archive import archive, settle

APP_SECRET = "app-secret-for-tests-0123456789"


class FakeGateway:
    """Kiro Crew's gateway, the two routes an app uses for artifacts. Records every request."""

    def __init__(self):
        self.requests, self.artifacts, self.tokens = [], {}, set()
        gw = self

        class H(BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def _answer(self, status, body):
                raw = json.dumps(body).encode()
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)

            def _do(self, method):
                n = int(self.headers.get("Content-Length") or 0)
                body = json.loads(self.rfile.read(n) or b"{}")
                path, _, query = self.path.partition("?")
                gw.requests.append({"method": method, "path": path, "query": query, "headers": dict(self.headers), "body": body})
                if method == "POST" and path == "/api/apps/petiht-studio/token":
                    if self.headers.get("X-App-Secret") != APP_SECRET:
                        return self._answer(403, {"error": "invalid secret"})
                    tok = f"tok-{len(gw.tokens)}"
                    gw.tokens.add(tok)
                    return self._answer(200, {"token": tok, "expires_in": 3600})
                tok = re.search(r"token=([^&]+)", query)
                if not tok or tok.group(1) not in gw.tokens:
                    return self._answer(401, {"error": "token"})
                if method == "POST" and path == "/api/artifacts":
                    if body["slug"] in gw.artifacts:
                        return self._answer(409, {"error": "exists"})
                    gw.artifacts[body["slug"]] = body
                    return self._answer(201, {"slug": body["slug"], "name": body["name"]})
                m = re.fullmatch(r"/api/artifacts/([\w-]+)", path)
                if method == "PATCH" and m and m.group(1) in gw.artifacts:
                    gw.artifacts[m.group(1)].update(body)
                    return self._answer(200, {"slug": m.group(1)})
                return self._answer(404, {"error": "no route"})

            def do_POST(self):  # noqa: N802
                self._do("POST")

            def do_PATCH(self):  # noqa: N802
                self._do("PATCH")

        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), H)
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()
        self.origin = f"http://127.0.0.1:{self.httpd.server_address[1]}"

    def env(self, origin=None, proof=None):
        origin = origin or self.origin
        return {"KIROCREW_GATEWAY_ORIGIN": origin, "KIROCREW_PROXY_SECRET": APP_SECRET,
                "KIROCREW_GATEWAY_ORIGIN_PROOF": proof or hmac.new(APP_SECRET.encode(), origin.encode(), hashlib.sha256).hexdigest()}


@pytest.fixture()
def gateway():
    g = FakeGateway()
    yield g
    g.httpd.shutdown()


def restored(studio, n=3):
    aid = archive(studio, n)
    studio.archives.start(aid, 21 * n)
    assert settle(studio, aid)["status"] == "done"
    return aid


def test_the_share_page_holds_only_what_was_chosen(studio, fake, gateway):
    studio.save_brandkit({"name": "Boutik Lakay"})
    aid = restored(studio)
    out = studio.archives.share(aid, {"title": "Fanmi Jean-Baptiste", "intro": "Foto grann ak granpè.",
                                      "items": [{"n": 0, "caption": "Grann, 1962"}, {"n": 2, "caption": "Lakay <Jakmel>"}],
                                      "artifact": False}, Gateway(gateway.env()))
    assert out["share"]["count"] == 2 and out["share"]["artifact"] is None
    page = studio.archives.share_file(aid).read_text(encoding="utf-8")
    assert page.count("<figure>") == 2 and page.count('src="data:image/') == 2
    assert "Fanmi Jean-Baptiste" in page and "Grann, 1962" in page and "Lakay &lt;Jakmel&gt;" in page
    # Rule 14: no Petiht link, no account, no prompt, no path, no id, no secret.
    a = studio.archives.get(aid)
    for leak in ("petiht.com", "127.0.0.1", "http://", "https://", USERNAME, PASSWORD, API_SECRET, "grann-0.jpg", "grann-1.jpg",
                 str(studio.store.root), studio.store.root.as_posix(), aid, a["items"][0]["creationId"], "Boutik Lakay", "Brand:"):
        assert leak not in page, leak
    assert len(re.findall(r"<img ", page)) == 2
    with pytest.raises(PetihtError):
        studio.archives.share(aid, {"items": [{"n": 9}]}, Gateway(gateway.env()))


def test_the_page_is_saved_as_an_artifact_through_the_gateway(studio, fake, gateway):
    aid = restored(studio, 2)
    gw = Gateway(gateway.env())
    out = studio.archives.share(aid, {"title": "Fanmi", "items": [{"n": 0, "caption": "Grann"}]}, gw)
    slug = f"petiht-album-{aid[3:]}"
    assert out["share"]["artifact"] == {"slug": slug, "name": "Fanmi"} and out["share"]["artifactError"] is None
    art = gateway.artifacts[slug]
    assert art["kind"] == "html" and art["content"] == studio.archives.share_file(aid).read_text(encoding="utf-8")
    assert art["tags"] == ["petiht-studio", "family-archive"]
    # Saving again changes the same artifact (409 → PATCH), with the token kept.
    studio.archives.share(aid, {"title": "Fanmi 2", "items": [{"n": 0, "caption": "Grann"}, {"n": 1, "caption": "Granpè"}]}, gw)
    assert gateway.artifacts[slug]["name"] == "Fanmi 2" and gateway.artifacts[slug]["content"].count("<figure>") == 2
    assert [r["method"] + " " + r["path"] for r in gateway.requests] == [
        "POST /api/apps/petiht-studio/token", "POST /api/artifacts", "POST /api/artifacts", f"PATCH /api/artifacts/{slug}"]
    # The secret went only in the token exchange's header, never in a body or a query.
    for r in gateway.requests:
        assert APP_SECRET not in json.dumps(r["body"]) and APP_SECRET not in r["query"]
        assert (r["headers"].get("X-App-Secret") == APP_SECRET) == (r["path"].endswith("/token"))


@pytest.mark.parametrize("bad", ["wrong-proof", "not-loopback", "no-secret", "path"])
def test_the_secret_goes_only_to_a_proven_loopback_gateway(studio, fake, gateway, bad):
    env = gateway.env()
    if bad == "wrong-proof":
        env["KIROCREW_GATEWAY_ORIGIN_PROOF"] = "0" * 64
    elif bad == "not-loopback":
        env = gateway.env(origin="http://example.com:5476")  # a proof made with the right secret, for a far host
    elif bad == "no-secret":
        env.pop("KIROCREW_PROXY_SECRET")
    else:
        env = gateway.env(origin=gateway.origin + "/elsewhere")
    gw = Gateway(env)
    assert gw.available() is False
    aid = restored(studio, 1)
    out = studio.archives.share(aid, {"title": "Fanmi", "items": [{"n": 0, "caption": ""}]}, gw)
    assert out["share"]["artifact"] is None and out["share"]["artifactError"]["code"] == "GATEWAY_UNAVAILABLE"
    assert gateway.requests == []  # nothing was sent anywhere
    assert studio.archives.share_file(aid).is_file()  # the file is still there to send (FA5.3)


def test_a_gateway_that_refuses_leaves_the_file(studio, fake, gateway):
    env = gateway.env()
    global APP_SECRET
    aid = restored(studio, 1)
    gw = Gateway({**env, "KIROCREW_PROXY_SECRET": "another-secret",
                  "KIROCREW_GATEWAY_ORIGIN_PROOF": hmac.new(b"another-secret", env["KIROCREW_GATEWAY_ORIGIN"].encode(), hashlib.sha256).hexdigest()})
    out = studio.archives.share(aid, {"items": [{"n": 0}]}, gw)
    assert out["share"]["artifactError"]["code"] == "GATEWAY_REFUSED" and "another-secret" not in json.dumps(out)
    assert studio.archives.share_file(aid).is_file()


def test_photos_are_made_smaller_and_lose_their_exif(studio, fake, tmp_path):
    import io

    from PIL import Image
    from studio.share import build_page

    big = tmp_path / "big.jpg"
    exif = Image.Exif()
    exif[0x010F] = "Grann camera"  # camera make; any EXIF must not survive
    Image.new("RGB", (3000, 2000), (120, 90, 60)).save(big, "JPEG", exif=exif)
    page = build_page("T", "", [(big, "x")], "f")
    import base64

    data = base64.b64decode(re.search(r'base64,([^"]+)"', page).group(1))
    with Image.open(io.BytesIO(data)) as im:
        assert max(im.size) == 1600 and not im.getexif()
    time.sleep(0)
