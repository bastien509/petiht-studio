"""R3, R4: settings, sign-in, two-factor, sign-out. The password is never stored, secrets never returned."""
import json

import pytest

from conftest import API_KEY, API_SECRET, PASSWORD, USERNAME
from studio.petiht import PetihtError
from studio.service import Studio


def all_text(data_dir):
    return "\n".join(p.read_text(encoding="utf-8", errors="replace") for p in data_dir.rglob("*") if p.is_file())


def test_status_before_setup(data_dir):
    # Default since the Petiht Studio bridge: the user only signs in with their Petiht account.
    s = Studio(data_dir)
    st = s.account.status()
    assert st == {"configured": True, "mode": "account", "signedIn": False, "username": None, "baseUrl": "https://petiht.com/apis/studio",
                  "language": "en", "halloween": False, "twoFactorPending": None, "demo": False, "activationPending": False}
    with pytest.raises(PetihtError) as e:
        s.credits()
    assert e.value.code == "NOT_SIGNED_IN"
    s.close()


def test_direct_api_still_needs_the_key(data_dir):
    s = Studio(data_dir)
    st = s.account.save_settings(baseUrl="https://petiht.com/apis/php")
    assert st["configured"] is False and st["mode"] == "key"
    with pytest.raises(PetihtError) as e:
        s.credits()
    assert e.value.code == "NOT_CONFIGURED"
    back = s.account.save_settings(useAccount=True)
    assert back["mode"] == "account" and back["configured"] and back["baseUrl"] == "https://petiht.com/apis/studio"
    s.close()


def test_sign_in_success_stores_token_not_password(studio, fake, data_dir):
    st = studio.account.status()
    assert st["configured"] and st["signedIn"] and st["username"] == USERNAME
    creds = json.loads((data_dir / "credentials" / "petiht.json").read_text(encoding="utf-8"))
    assert set(creds) == {"apiKey", "apiSecret", "token", "username", "userId"}
    assert creds["token"] in fake.tokens
    assert PASSWORD not in all_text(data_dir)
    # The password went to auth/signin once, with the desktop device fields, and nowhere else.
    signin = fake.calls("auth/signin")
    assert len(signin) == 1
    assert signin[0].json["password"] == PASSWORD and signin[0].json["device_type"] == "D"
    assert set(signin[0].json) == {"username_email", "password", "device_name", "device_type", "device_os_version"}
    assert all(PASSWORD.encode() not in r.body for r in fake.requests if r.path != "auth/signin")
    # No secret in the status the page sees.
    text = json.dumps(st)
    assert API_KEY not in text and API_SECRET not in text and creds["token"] not in text


def test_sign_in_failure_stores_nothing(studio_signed_out, data_dir):
    with pytest.raises(PetihtError) as e:
        studio_signed_out.account.sign_in(USERNAME, "wrong password")
    assert e.value.code == "PETIHT_ERROR"
    assert e.value.message == "The password you entered is incorrect"
    assert studio_signed_out.account.status()["signedIn"] is False
    assert "wrong password" not in all_text(data_dir)


def test_two_factor_asks_for_the_code_then_signs_in(studio_signed_out, fake):
    fake.two_factor = True
    out = studio_signed_out.account.sign_in(USERNAME, PASSWORD)
    assert out["signedIn"] is False
    assert out["twoFactor"]["method"] == "Email"
    assert out["twoFactor"]["message"] == "Enter the code Petiht sent you (Email)."
    with pytest.raises(PetihtError) as e:
        studio_signed_out.account.two_factor("000000")
    assert e.value.message == "Invalid code, please try again"
    st = studio_signed_out.account.two_factor(fake.two_factor_code)
    assert st["signedIn"] and st["username"] == USERNAME
    call = fake.calls("auth/two_factor_authentication")[-1].json
    assert call["two_factor_key"] == fake.two_factor_code and call["user_id"] == str(fake.user_id)


def test_two_factor_without_a_pending_sign_in_explains(studio_signed_out):
    with pytest.raises(PetihtError) as e:
        studio_signed_out.account.two_factor("123456")
    assert e.value.code == "TWO_FACTOR_REQUIRED"
    assert "Sign in with the Petiht app to finish two-factor sign-in." in e.value.message


def test_sign_out_deletes_the_token(studio, fake, data_dir):
    token = studio.store.credentials()["token"]
    st = studio.account.sign_out()
    assert st["signedIn"] is False and st["username"] is None
    assert "token" not in json.loads((data_dir / "credentials" / "petiht.json").read_text(encoding="utf-8"))
    assert token not in fake.tokens  # also ended on Petiht
    assert token not in all_text(data_dir)


def test_keys_are_write_only_and_empty_keeps_them(studio):
    studio.account.save_settings(apiKey="", apiSecret="")
    assert studio.store.credentials()["apiKey"] == API_KEY
    with pytest.raises(PetihtError):
        studio.account.save_settings(apiKey="has spaces in it")
    st = studio.account.forget_keys()
    assert st["configured"] is False and st["signedIn"] is False


def test_changing_base_url_signs_out(studio):
    studio.account.save_settings(baseUrl="http://localhost:9/apis/php")
    assert studio.account.status()["signedIn"] is False


def test_bad_base_url_refused(studio):
    with pytest.raises(PetihtError) as e:
        studio.account.save_settings(baseUrl="https://example.com/apis/php")
    assert e.value.code == "BAD_BASE_URL"


def test_language(studio):
    assert studio.account.save_settings(language="ht")["language"] == "ht"
    studio.credits()
    assert studio_lang_header(studio) == "ht_HT"
    with pytest.raises(PetihtError):
        studio.account.save_settings(language="de")


def studio_lang_header(studio):
    return studio.client().headers()["x-lang"]


def test_expired_token_is_forgotten(studio, fake):
    fake.tokens.clear()
    with pytest.raises(PetihtError) as e:
        studio.credits()
    assert e.value.code == "NOT_SIGNED_IN"
    studio.on_error(e.value)
    assert studio.account.status()["signedIn"] is False


def test_halloween_look_is_off_by_default_and_saved_with_the_settings(data_dir):
    """spec halloween-theme HW12: Settings → Appearance; Petiht's own look first, the choice kept at the next start."""
    s = Studio(data_dir)
    assert s.account.status()["halloween"] is False
    assert s.account.save_settings(halloween=True)["halloween"] is True
    saved = json.loads((data_dir / "settings.json").read_text(encoding="utf-8"))
    assert saved["halloween"] is True
    s.close()
    again = Studio(data_dir)  # the next start
    assert again.account.status()["halloween"] is True
    assert again.account.save_settings(language="fr")["halloween"] is True  # other settings keep it
    assert again.account.save_settings(halloween=False)["halloween"] is False
    for bad in ("yes", 1, "true"):
        with pytest.raises(PetihtError) as e:
            again.account.save_settings(halloween=bad)
        assert e.value.code == "BAD_REQUEST"
    assert again.account.status()["halloween"] is False
    again.close()
    (data_dir / "settings.json").write_text(json.dumps({"halloween": "on"}), encoding="utf-8")
    third = Studio(data_dir)
    assert third.account.status()["halloween"] is False  # only a real true turns it on
    third.close()
