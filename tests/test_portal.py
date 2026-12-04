"""petiht-portal PT2, PT5: Buy AI credits, Get Pro, Add money open a one-time Petiht portal link.

The opener is injected: no browser opens and nothing reaches petiht.com (security rules 21-23).
"""
import json
import logging

import pytest

from fake_petiht import _err, _ok
from studio.portal import check_link
from test_server import app  # noqa: F401 (fixture)


class Opener:
    def __init__(self, answer=True):
        self.urls, self.answer = [], answer

    def __call__(self, url):
        self.urls.append(url)
        if isinstance(self.answer, Exception):
            raise self.answer
        return self.answer


@pytest.fixture()
def opener(studio):
    o = Opener()
    studio.portal.open_url = o
    studio.portal.open_in_demo = True  # the fake Petiht is on loopback; open into the opener anyway
    return o


def everything_written(data_dir) -> str:
    return "\n".join(p.read_text(encoding="utf-8", errors="replace") for p in data_dir.rglob("*") if p.is_file())


@pytest.mark.parametrize("to", ["credits", "pro", "topup", "dashboard"])
def test_each_button_opens_a_new_portal_link(studio, fake, opener, to):
    out = studio.portal.open(to)
    assert out == {"opened": True, "target": to}  # the link never comes back to the page
    [call] = fake.calls("studio/portal_link")
    assert call.json == {"to": to} and call.headers.get("x-auth-token")
    [url] = opener.urls
    assert url == f"https://petiht.com/portal/studio-login?c={fake.portal_codes[0]}&to={to}"


def test_a_new_link_on_every_click_and_none_kept(studio, fake, opener, data_dir, caplog):
    caplog.set_level(logging.DEBUG)
    answers = [studio.portal.open("credits") for _ in range(3)]
    assert len(fake.calls("studio/portal_link")) == 3 and len(set(opener.urls)) == 3
    written = everything_written(data_dir)
    for code in fake.portal_codes:
        assert code not in written and code not in caplog.text and code not in json.dumps(answers)
        assert code not in json.dumps(studio.jobs.list())


@pytest.mark.parametrize("to", ["", "shop", "CREDITS", None, 3, ["credits"], "credits&to=pro"])
def test_a_bad_target_is_refused_before_petiht(studio, fake, opener, to):
    with pytest.raises(Exception) as e:
        studio.portal.open(to)
    assert e.value.code == "BAD_REQUEST"
    assert fake.calls("studio/portal_link") == [] and opener.urls == []


GOOD = "https://petiht.com/portal/studio-login?c=" + "a" * 48 + "&to=credits"


@pytest.mark.parametrize("url", [
    "http://petiht.com/portal/studio-login?c=1&to=credits",
    "https://petiht.com.evil.example/portal/studio-login?c=1",
    "https://petiht.com/portal/studio-login.evil.example/?c=1",
    "https://petiht.com/portal/studio-loginx?c=1",
    "https://evil@petiht.com/portal/studio-login?c=1",
    "https://petiht.com:8443/portal/studio-login?c=1",
    "https://www.petiht.com/portal/studio-login?c=1",
    "https://petiht.com/portal/credits",
    "https://petiht.com/portal/studio-login?c=1 &to=credits",
    "https://petiht.com/portal/studio-login?c=1\n",
    "https://petiht.com/portal/studio-login#c=1",
    "https://petiht.com/portal/studio-login?c=" + "a" * 1000,
    "javascript:alert(1)",
    "", None, 7,
])
def test_only_the_petiht_portal_is_opened(studio, fake, opener, url):
    assert not check_link(url)
    fake.portal_reply = _ok({"url": url, "target": "credits", "expires_in": 120})
    with pytest.raises(Exception) as e:
        studio.portal.open("credits")
    assert e.value.code == "PORTAL_LINK_REFUSED" and opener.urls == []
    assert (str(url) not in e.value.message) if url else True


def test_the_good_link_shape_passes():
    assert check_link(GOOD)
    assert check_link("https://petiht.com/portal/studio-login?c=abc&to=pro&x=1")


def test_too_many_links(studio, fake, opener):
    fake.portal_max = 2
    studio.portal.open("credits")
    studio.portal.open("pro")
    with pytest.raises(Exception) as e:
        studio.portal.open("topup")
    assert (e.value.code, e.value.message, e.value.status) == ("TOO_MANY_LINKS", "Too many tries. Wait a few minutes.", 429)
    assert len(opener.urls) == 2 and len(fake.calls("studio/portal_link")) == 3  # never retried


@pytest.mark.parametrize("reply,code", [
    (_err(401, "You are not logged in"), "NOT_SIGNED_IN"),
    (_err(500, "Please try again in a moment"), "TRY_AGAIN"),
    (_err(404, "Not found"), "TRY_AGAIN"),
])
def test_petiht_refusals(studio, fake, opener, reply, code):
    fake.portal_reply = reply
    with pytest.raises(Exception) as e:
        studio.portal.open("credits")
    assert e.value.code == code and opener.urls == [] and len(fake.calls("studio/portal_link")) == 1


def test_the_browser_not_opening(studio, fake, opener):
    opener.answer = False
    with pytest.raises(Exception) as e:
        studio.portal.open("credits")
    assert e.value.code == "BROWSER_FAILED"
    opener.answer = OSError("cannot start " + "https://petiht.com/portal/studio-login?c=secret")
    with pytest.raises(Exception) as e:
        studio.portal.open("credits")
    assert e.value.code == "BROWSER_FAILED" and "studio-login" not in e.value.message


def test_demo_mode_opens_nothing(studio, fake):
    o = Opener()
    studio.portal.open_url = o  # open_in_demo stays False: the API address is loopback
    assert studio.portal.open("credits") == {"opened": False, "demo": True, "target": "credits"}
    assert o.urls == [] and len(fake.calls("studio/portal_link")) == 1


def test_the_real_opener_respects_the_no_open_switch(studio, fake, monkeypatch):
    import webbrowser
    monkeypatch.setenv("PETIHT_STUDIO_NO_OPEN", "1")
    monkeypatch.setattr(webbrowser, "open", lambda *a, **k: pytest.fail("a browser was opened"))
    from studio.portal import _open_in_browser
    assert _open_in_browser(GOOD) is False


def test_signed_out_asks_nothing(studio_signed_out, fake):
    with pytest.raises(Exception) as e:
        studio_signed_out.portal.open("credits")
    assert e.value.code == "NOT_SIGNED_IN" and fake.calls("studio/portal_link") == []


def test_pro_status_and_credits(studio, fake):
    assert studio.portal.plan() == {"isPro": False, "packageName": None}
    fake.is_pro_member = True
    assert studio.portal.plan() == {"isPro": True, "packageName": "Pro Monthly"}
    assert fake.calls("packages/status")[0].headers.get("x-auth-token")
    c = studio.credits()
    assert c["credits"] == fake.video_credits == 500.0
    fake.video_credits = 620.0  # bought on petiht.com: the same account
    assert studio.credits()["credits"] == 620.0


def test_the_routes_answer_without_the_link(app, fake):
    from test_server import call
    base, st = app
    call(base, "POST", "/api/settings", {"baseUrl": fake.base_url, "apiKey": "test-key-0123456789abcdef",
                                         "apiSecret": "test-secret-fedcba9876543210-very-secret"})
    from conftest import PASSWORD, USERNAME
    assert call(base, "POST", "/api/signin", {"usernameEmail": USERNAME, "password": PASSWORD})[0] == 200
    s, out, _ = call(base, "POST", "/api/portal", {"to": "pro"})
    assert s == 200 and out == {"opened": False, "demo": True, "target": "pro"}  # loopback: nothing opened
    assert fake.portal_codes[0] not in json.dumps(out)
    s, out, _ = call(base, "POST", "/api/portal", {"to": "shop"})
    assert (s, out["code"]) == (400, "BAD_REQUEST")
    fake.portal_max = 1
    s, out, _ = call(base, "POST", "/api/portal", {"to": "credits"})
    assert (s, out["code"], out["error"]) == (429, "TOO_MANY_LINKS", "Too many tries. Wait a few minutes.")
    s, out, _ = call(base, "GET", "/api/account/plan")
    assert s == 200 and out == {"isPro": False, "packageName": None}
