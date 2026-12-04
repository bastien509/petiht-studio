"""registration RG2-RG4: create a Petiht account, activation, field errors, backend validation, demo mode."""
import json
import logging
import socket

import pytest
from conftest import API_KEY, API_SECRET
from studio.account import FIELD_FOR
from studio.petiht import PetihtError

PW = "Kreyol-Nouvo-2026!"


def form(**over):
    f = {"username": "tijan.lakay", "email": "tijan@example.com", "password": PW, "passwordConfirm": PW,
         "firstName": "Ti", "lastName": "Jan", "terms": True}
    f.update(over)
    return f


@pytest.fixture()
def fresh(studio_signed_out):
    """A Studio set up for the fake Petiht and signed out: a Kiro Crew user without a Petiht account."""
    return studio_signed_out


def everything_written(data_dir) -> str:
    return "\n".join(p.read_text(encoding="utf-8", errors="replace") for p in data_dir.rglob("*") if p.is_file())


def test_sign_up_signs_in_and_never_keeps_the_password(fresh, fake, data_dir, caplog):
    caplog.set_level(logging.DEBUG)
    out = fresh.account.sign_up(form())
    assert out["signedIn"] and out["username"] == "tijan.lakay" and out["welcome"] is True and not out["activationPending"]
    [call] = fake.calls("auth/signup")
    body = call.json
    assert body == {"username": "tijan.lakay", "email": "tijan@example.com", "password": PW, "password_confirm": PW,
                    "first_name": "Ti", "last_name": "Jan", "privacy_agree": "on", "device_name": "Petiht Studio (Kiro Crew)",
                    "device_type": "D", "device_os_version": body["device_os_version"]}
    assert "x-auth-token" not in call.headers  # auth=False
    creds = json.loads((data_dir / "credentials" / "petiht.json").read_text(encoding="utf-8"))
    assert set(creds) == {"apiKey", "apiSecret", "token", "username", "userId"} and creds["userId"] == "1000"
    assert PW not in everything_written(data_dir) and PW not in json.dumps(out) and PW not in caplog.text
    assert fresh.credits()["videoCredits"] == fake.video_credits  # the new account's credit balance


@pytest.mark.parametrize("code,field", sorted(FIELD_FOR.items()) + [("too_young", "form"), ("registration_closed", "form"),
                                                                    ("invitation_invalid", "form"), ("server_error", "form")])
def test_each_petiht_error_code_goes_to_its_field(fresh, code, field):
    e = fresh.account._signup_error(PetihtError("PETIHT_ERROR", f"Petiht says {code}", 400, {"error_code": code}), (PW, PW))
    assert (e.code, e.extra["field"], e.extra["reason"], e.message) == ("SIGNUP_REFUSED", field, code, f"Petiht says {code}")


@pytest.mark.parametrize("over,field,message", [
    ({"username": "manmanjo"}, "username", "Sorry, it looks like manmanjo belongs to an existing account"),
    ({"username": "admin"}, "username", "You can't use admin as username"),
    ({"email": "manmanjo@example.com"}, "email", "Sorry, it looks like manmanjo@example.com belongs to an existing account"),
    ({"email": "tijan@example"}, "email", "Please enter a valid email address"),
    ({"password": "x" * 70, "passwordConfirm": "x" * 70}, "password", "Your password must be less than 64 characters long. Please try another"),
])
def test_petihts_own_message_next_to_the_field(fresh, fake, over, field, message):
    with pytest.raises(PetihtError) as e:
        fresh.account.sign_up(form(**over))
    assert (e.value.code, e.value.extra["field"], e.value.message) == ("SIGNUP_REFUSED", field, message)
    assert not fresh.account.status()["signedIn"]


def test_too_many_accounts_is_rate_limited_and_scrubbed(fresh, fake):
    fake.max_accounts = 1
    fresh.account.sign_up(form())
    fresh.account.sign_out()
    with pytest.raises(PetihtError) as e:
        fresh.account.sign_up(form(username="manno", email="manno@example.com"))
    assert e.value.code == "RATE_LIMITED" and e.value.extra == {"field": "form", "reason": "max_accounts"}
    leaky = fresh.account._signup_error(PetihtError("PETIHT_ERROR", f"bad {PW} here", 400, {"error_code": "x"}), (PW, PW))
    assert PW not in leaky.message and "[hidden]" in leaky.message


def test_a_404_or_401_on_sign_up_is_a_silent_try_again(fresh, fake):
    fake.bridge_signup_closed = True
    with pytest.raises(PetihtError) as e:
        fresh.account.sign_up(form())
    assert (e.value.code, e.value.message, e.value.extra) == ("TRY_AGAIN", "Try again in a moment.", {"field": "form"})
    e2 = fresh.account._signup_error(PetihtError("NOT_SIGNED_IN", "You are signed out", 401), (PW, PW))
    assert e2.code == "TRY_AGAIN"


def answer(status, body=None, raw=None):
    from fake_petiht import _Reply

    return _Reply(status, body, raw=raw)


@pytest.mark.parametrize("reply,code,field,message", [
    # The live bridge's own refusals (apis/studio): its per-network limit, a field that is not plain text, its PETIHT_ERROR.
    (answer(429, {"status": "error", "error_code": "RATE_LIMITED", "message": "Too many new accounts from this network. Try again later."}),
     "RATE_LIMITED", "form", "Too many new accounts from this network. Try again later."),
    (answer(400, {"status": "error", "error_code": "BAD_REQUEST", "message": "Each field must be plain text."}),
     "SIGNUP_REFUSED", "form", "Each field must be plain text."),
    (answer(502, {"status": "error", "error_code": "PETIHT_ERROR", "message": "Petiht answered without JSON."}),
     "TRY_AGAIN", "form", "Try again in a moment."),
    (answer(502, raw=(b"<html>Bad gateway</html>", "text/html")), "TRY_AGAIN", "form", "Try again in a moment."),
    (answer(200, raw=(b"not json", "text/plain")), "TRY_AGAIN", "form", "Try again in a moment."),
])
def test_each_live_bridge_answer_goes_to_the_form(fresh, fake, reply, code, field, message):
    fake.signup_reply = reply
    with pytest.raises(PetihtError) as e:
        fresh.account.sign_up(form())
    assert (e.value.code, e.value.extra["field"], e.value.message) == (code, field, message)
    assert not fresh.account.status()["signedIn"] and PW not in e.value.message


def test_only_fields_the_bridge_forwards_each_within_its_limit(fresh, fake):
    from studio.account import BRIDGE_SIGNUP_FIELDS, FIELD_MAX

    fresh.account.sign_up(form(password="p" * 64, passwordConfirm="p" * 64))  # Petiht's own maximum is 64
    body = fake.calls("auth/signup")[0].json
    assert set(body) <= BRIDGE_SIGNUP_FIELDS
    assert all(isinstance(v, str) and len(v) <= FIELD_MAX for v in body.values())
    fresh.account.sign_out()
    with pytest.raises(PetihtError) as e:
        fresh.account.sign_up(form(username="manno", email="m@example.com", password="p" * 257, passwordConfirm="p" * 257))
    assert e.value.code == "BAD_REQUEST" and e.value.extra == {"field": "password"} and len(fake.calls("auth/signup")) == 1


def test_activation_without_the_token_goes_back_to_sign_in(fresh, fake):
    fake.activation_required = True
    fresh.account.sign_up(form())
    fake.tokens.clear()  # the bridge no longer takes this token: 401 NOT_SIGNED_IN
    fake.signups[0]["token"] = "gone"
    with pytest.raises(PetihtError) as e:
        fresh.account.activate("482910")
    assert e.value.code == "NOT_SIGNED_IN" and e.value.extra == {"field": "form"}
    st = fresh.account.status()
    assert not st["activationPending"] and not st["signedIn"] and "pendingToken" not in fresh.store.credentials()


def test_activation_required_then_code_then_signed_in(fresh, fake, data_dir):
    fake.activation_required = True
    out = fresh.account.sign_up(form())
    assert out["activation"] == {"needed": True} and out["activationPending"] and not out["signedIn"]
    creds = json.loads((data_dir / "credentials" / "petiht.json").read_text(encoding="utf-8"))
    assert {"pendingToken", "pendingUser", "pendingUserId"} <= set(creds) and "token" not in creds
    assert "pendingToken" not in json.dumps(out) and creds["pendingToken"] not in json.dumps(out)
    with pytest.raises(PetihtError) as e:
        fresh.credits()  # not signed in until the code is entered
    assert e.value.code == "NOT_SIGNED_IN"
    with pytest.raises(PetihtError) as e:
        fresh.account.activate("000000")
    assert (e.value.code, e.value.extra["field"], e.value.message) == ("ACTIVATION_REFUSED", "code", "Invalid verification code")
    with pytest.raises(PetihtError) as e:
        fresh.account.activate("12")
    assert e.value.code == "BAD_REQUEST" and fake.calls("auth/activation")[-1].json == {"code": "000000"}
    assert fresh.account.resend_activation()["resent"] is True and fake.activation_emails == ["482910", "482911"]
    assert fake.calls("auth/activation_resend")[0].headers["x-auth-token"] == creds["pendingToken"]
    done = fresh.account.activate(" 482911 ")
    assert done["signedIn"] and done["welcome"] and done["username"] == "tijan.lakay" and not done["activationPending"]
    creds = json.loads((data_dir / "credentials" / "petiht.json").read_text(encoding="utf-8"))
    assert "pendingToken" not in creds and creds["token"] and fresh.credits()["videoCredits"] == fake.video_credits


def test_back_to_sign_in_forgets_the_pending_account(fresh, fake, data_dir):
    fake.activation_required = True
    fresh.account.sign_up(form())
    token = fresh.store.credentials()["pendingToken"]
    out = fresh.account.sign_out()
    assert not out["activationPending"] and "pendingToken" not in fresh.store.credentials()
    assert fake.calls("auth/signout")[0].headers["x-auth-token"] == token and token not in fake.tokens
    with pytest.raises(PetihtError):
        fresh.account.activate("482910")


@pytest.mark.parametrize("over,field", [
    ({"username": "Ti Jan"}, "username"), ({"username": "tj"}, "username"), ({"username": "x" * 33}, "username"),
    ({"username": None}, "username"), ({"email": ""}, "email"), ({"email": "no-at-sign"}, "email"),
    ({"email": "a@" + "b" * 200}, "email"), ({"password": "12345", "passwordConfirm": "12345"}, "password"),
    ({"password": "p" * 501, "passwordConfirm": "p" * 501}, "password"), ({"passwordConfirm": "other-one"}, "passwordConfirm"),
    ({"terms": False}, "terms"), ({"terms": "on"}, "terms"), ({"terms": None}, "terms"), ({"firstName": "x" * 61}, "firstName"),
])
def test_backend_validation_refuses_before_calling_petiht(fresh, fake, over, field):
    with pytest.raises(PetihtError) as e:
        fresh.account.sign_up(form(**over))
    assert e.value.code == "BAD_REQUEST" and e.value.extra == {"field": field}
    assert fake.calls("auth/signup") == [] and PW not in e.value.message


def test_demo_mode_never_resolves_or_calls_petiht_com(fresh, fake, monkeypatch):
    """The fake Petiht on 127.0.0.1 is a local demo Petiht: DEMO is on, nothing leaves this computer."""
    fake.activation_required = True
    asked = []
    real = socket.getaddrinfo

    def watch(host, *a, **k):
        asked.append(host)
        if "petiht.com" in str(host):
            raise AssertionError("tried to reach petiht.com")
        return real(host, *a, **k)

    monkeypatch.setattr(socket, "getaddrinfo", watch)
    assert fresh.account.status()["demo"] is True
    fresh.account.sign_up(form())
    fresh.account.resend_activation()
    assert fresh.account.activate(fake.activation_code)["signedIn"]
    assert asked and all(h in ("127.0.0.1", "localhost") for h in asked)
    assert {c.path for c in fake.requests} >= {"auth/signup", "auth/activation_resend", "auth/activation"}


def test_the_real_address_is_not_demo(data_dir):
    from studio.service import Studio

    s = Studio(data_dir)
    try:
        assert s.account.status()["demo"] is False
        s.account.save_settings(baseUrl="https://petiht.com/apis/php", apiKey=API_KEY, apiSecret=API_SECRET)
        assert s.account.status()["demo"] is False
    finally:
        s.close()
