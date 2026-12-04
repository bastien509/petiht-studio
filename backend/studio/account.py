"""Settings, sign-in, two-factor, sign-up with activation, and sign-out (R3, R4; spec registration).

The password goes once to Petiht's ``auth/signin`` (or ``auth/signup``, with its confirmation)
and is dropped: it is a local variable of ``sign_in`` / ``sign_up`` and nothing else. Only the token and the username are kept,
in the masked credentials folder. ``status()`` is the only view the page gets:
``configured`` and ``signedIn`` booleans, the username, base URL and language.
"""
from __future__ import annotations

import platform
import re
import threading
import time
import urllib.parse
from typing import Any, Callable

from .petiht import DEFAULT_BASE_URL, PetihtClient, PetihtError, _is_loopback, check_base_url, is_bridge
from .store import LANGS, DataStore

TWO_FACTOR_TTL = 600
KEY_RE = re.compile(r"^[\x21-\x7e]{8,256}$")  # printable, no spaces
TWO_FACTOR_FALLBACK = "Sign in with the Petiht app to finish two-factor sign-in."
USERNAME_RE = re.compile(r"^[a-z0-9_.]{3,32}$")
CODE_RE = re.compile(r"^[0-9A-Za-z]{4,12}$")
# Petiht's sign-up error_code (includes/class-user.php sign_up) -> the form field it is about.
FIELD_FOR = {
    "username_invalid": "username", "username_reserved": "username", "username_taken": "username",
    "email_required": "email", "email_invalid": "email", "email_taken": "email",
    "password_too_short": "password", "password_too_long": "password", "password_needs_uppercase": "password",
    "password_needs_lowercase": "password", "password_needs_number": "password", "password_needs_special": "password",
    "password_mismatch": "passwordConfirm",
}
RATE_CODES = ("max_accounts", "RATE_LIMITED")
TRY_AGAIN = "Try again in a moment."
# The only fields the Petiht Studio bridge forwards to auth/signup (it drops the rest); each at most 256 characters.
BRIDGE_SIGNUP_FIELDS = frozenset({
    "username", "email", "password", "password_confirm", "first_name", "last_name", "privacy_agree", "newsletter_agree",
    "gender", "birth_day", "birth_month", "birth_year", "phone", "invitation_code", "device_type", "device_os_version", "device_name",
})
FIELD_MAX = 256


def device_fields() -> dict[str, str]:
    # device_type D = Desktop (apis/php/modules/auth/controller.php _api_device_info_from_body).
    return {
        "device_name": "Petiht Studio (Kiro Crew)",
        "device_type": "D",
        "device_os_version": f"{platform.system()} {platform.release()}".strip()[:60],
    }


class Account:
    def __init__(self, store: DataStore, make_client: Callable[..., PetihtClient]) -> None:
        self.store = store
        self._make_client = make_client
        self._pending: dict[str, Any] | None = None  # two-factor: {userId, method, at}
        self._lock = threading.Lock()

    # -- view -----------------------------------------------------------------
    def status(self) -> dict[str, Any]:
        c = self.store.credentials()
        s = self.store.settings()
        pending = self._pending if self._pending and time.time() - self._pending["at"] < TWO_FACTOR_TTL else None
        return {
            "configured": is_bridge(s["baseUrl"]) or bool(c.get("apiKey") and c.get("apiSecret")),
            # A local demo Petiht (loopback): the page shows a DEMO banner (security rule 19).
            "demo": _is_loopback((urllib.parse.urlsplit(s["baseUrl"]).hostname or "").lower()),
            "activationPending": bool(c.get("pendingToken")) and not c.get("token"),
            "mode": "account" if is_bridge(s["baseUrl"]) else "key",
            "signedIn": bool(c.get("token")),
            "username": c.get("username") if c.get("token") else None,
            "baseUrl": s["baseUrl"],
            "language": s["language"],
            "halloween": s["halloween"],
            "twoFactorPending": {"method": pending["method"]} if pending else None,
        }

    # -- settings -------------------------------------------------------------
    def save_settings(
        self,
        baseUrl: str | None = None,  # noqa: N803 (page field names)
        apiKey: str | None = None,  # noqa: N803
        apiSecret: str | None = None,  # noqa: N803
        language: str | None = None,
        useAccount: bool = False,  # noqa: N803: back to the Petiht Studio bridge (no key)
        halloween: bool | None = None,
    ) -> dict[str, Any]:
        changes: dict[str, Any] = {}
        if useAccount:
            baseUrl = DEFAULT_BASE_URL
        if baseUrl is not None and baseUrl.strip():
            url = check_base_url(baseUrl)
            if url != self.store.settings()["baseUrl"]:
                changes["baseUrl"] = url
                # A token belongs to the server that issued it.
                self.store.update_credentials(token=None, username=None, userId=None)
        if language is not None:
            if language not in LANGS:
                raise PetihtError("BAD_REQUEST", "Language must be en, ht or fr.")
            changes["language"] = language
        if halloween is not None:
            if not isinstance(halloween, bool):
                raise PetihtError("BAD_REQUEST", "'halloween' must be true or false.")
            changes["halloween"] = halloween
        if changes:
            self.store.update_settings(**changes)
        creds: dict[str, Any] = {}
        for field, value in (("apiKey", apiKey), ("apiSecret", apiSecret)):
            if value is None or value == "":
                continue  # write-only fields: empty means "keep what is stored"
            if not isinstance(value, str) or not KEY_RE.match(value.strip()):
                raise PetihtError("BAD_REQUEST", "The API key and secret are 8 to 256 characters, without spaces.")
            creds[field] = value.strip()
        if creds:
            self.store.update_credentials(**creds, token=None, username=None, userId=None)
        return self.status()

    def forget_keys(self) -> dict[str, Any]:
        self.store.update_credentials(apiKey=None, apiSecret=None, token=None, username=None, userId=None)
        self._pending = None
        return self.status()

    # -- sign-in --------------------------------------------------------------
    def sign_in(self, username_email: str, password: str) -> dict[str, Any]:
        if not isinstance(username_email, str) or not username_email.strip() or len(username_email) > 200:
            raise PetihtError("BAD_REQUEST", "Enter your Petiht username or email.")
        if not isinstance(password, str) or not password or len(password) > 500:
            raise PetihtError("BAD_REQUEST", "Enter your Petiht password.")
        client = self._make_client(signed=False)
        body = {"username_email": username_email.strip(), "password": password, **device_fields()}
        try:
            answer = client.post("auth/signin", body, auth=False, timeout=30)
        finally:
            body["password"] = ""
            del password
        return self._accept(answer.get("data"))

    def two_factor(self, code: str) -> dict[str, Any]:
        p = self._pending
        if not p or time.time() - p["at"] >= TWO_FACTOR_TTL:
            self._pending = None
            raise PetihtError("TWO_FACTOR_REQUIRED", "Sign in again first. " + TWO_FACTOR_FALLBACK)
        if not isinstance(code, str) or not re.fullmatch(r"\s*[0-9A-Za-z]{4,12}\s*", code):
            raise PetihtError("BAD_REQUEST", "Enter the code Petiht sent you.")
        client = self._make_client(signed=False)
        answer = client.post(
            "auth/two_factor_authentication",
            {"two_factor_key": code.strip(), "user_id": p["userId"], **device_fields()},
            auth=False,
            timeout=30,
        )
        return self._accept(answer.get("data"))

    def _accept(self, data: Any) -> dict[str, Any]:
        if isinstance(data, dict) and data.get("2FA"):
            uid = str(data.get("user_id") or "")
            if not uid:
                raise PetihtError("TWO_FACTOR_REQUIRED", TWO_FACTOR_FALLBACK)
            method = str(data.get("method") or "email")[:60]
            self._pending = {"userId": uid, "method": method, "at": time.time()}
            return {**self.status(), "twoFactor": {"method": method, "message": f"Enter the code Petiht sent you ({method})."}}
        token = data.get("token") if isinstance(data, dict) else None
        if not isinstance(token, str) or not token:
            raise PetihtError("PETIHT_ERROR", "Petiht did not send a sign-in token. Try again.")
        user = data.get("user") if isinstance(data.get("user"), dict) else {}
        self._pending = None
        self.store.update_credentials(
            pendingToken=None, pendingUser=None, pendingUserId=None,
            token=token,
            username=str(user.get("user_name") or "")[:80] or None,
            userId=str(user.get("user_id") or "")[:20] or None,
        )
        return self.status()

    # -- sign-up (spec registration) --------------------------------------------
    def sign_up(self, body: Any) -> dict[str, Any]:
        """Create a Petiht account. Security rules 15-17: both passwords are local only, blanked after the call."""
        if not isinstance(body, dict):
            raise PetihtError("BAD_REQUEST", "Send the form as an object.")
        password = body.pop("password", None)
        password_confirm = body.pop("passwordConfirm", None)
        try:
            req = self._signup_body(body, password, password_confirm)
            client = self._make_client(signed=False)
            try:
                answer = client.post("auth/signup", req, auth=False, timeout=30)
            except PetihtError as e:
                raise self._signup_error(e, (password, password_confirm)) from None
            finally:
                req["password"] = ""
                req["password_confirm"] = ""
        finally:
            password = password_confirm = None
            del password, password_confirm
        data = answer.get("data")
        user = data.get("user") if isinstance(data, dict) and isinstance(data.get("user"), dict) else {}
        if isinstance(data, dict) and str(user.get("user_activated", "1")).strip().lower() in ("0", "false", ""):
            token = data.get("token")
            if not isinstance(token, str) or not token:
                raise PetihtError("PETIHT_ERROR", "Petiht did not send a sign-in token. Try again.")
            self._pending = None
            self.store.update_credentials(
                token=None, username=None, userId=None, pendingToken=token,
                pendingUser=str(user.get("user_name") or "")[:80] or None,
                pendingUserId=str(user.get("user_id") or "")[:20] or None,
            )
            return {**self.status(), "activation": {"needed": True}}
        out = self._accept(data)
        return {**out, "welcome": True} if out.get("signedIn") else out

    @staticmethod
    def _signup_body(body: dict[str, Any], password: Any, password_confirm: Any) -> dict[str, Any]:
        """Security rule 16: the form is checked here before Petiht is called."""
        def bad(field: str, message: str) -> PetihtError:
            return PetihtError("BAD_REQUEST", message, extra={"field": field})

        username, email = body.get("username"), body.get("email")
        if not isinstance(username, str) or not USERNAME_RE.match(username.strip()):
            raise bad("username", "Use 3 to 32 characters: lowercase letters, numbers, _ and .")
        if not isinstance(email, str) or not email.strip() or len(email.strip()) > 200 or "@" not in email:
            raise bad("email", "Enter your email address.")
        if not isinstance(password, str) or not 6 <= len(password) <= FIELD_MAX:
            raise bad("password", "Use a password of at least 6 characters.")
        if not isinstance(password_confirm, str) or password_confirm != password:
            raise bad("passwordConfirm", "The two passwords are not the same.")
        names: dict[str, str] = {}
        for field, key in (("firstName", "first_name"), ("lastName", "last_name")):
            v = body.get(field) or ""
            if not isinstance(v, str) or len(v.strip()) > 60:
                raise bad(field, "Use 60 characters or fewer.")
            names[key] = v.strip()
        if body.get("terms") is not True:
            raise bad("terms", "Agree to the Petiht Terms and Privacy Policy to create an account.")
        return {"username": username.strip(), "email": email.strip(), "password": password,
                "password_confirm": password_confirm, **names, "privacy_agree": "on", **device_fields()}

    @staticmethod
    def _signup_error(e: PetihtError, secrets: tuple[Any, ...]) -> PetihtError:
        message = e.message
        for s in secrets:
            if isinstance(s, str) and len(s) >= 4:
                message = message.replace(s, "[hidden]")
        code = str((e.extra or {}).get("error_code") or "")
        if e.code in ("PETIHT_UNREACHABLE", "PETIHT_TIMEOUT", "NOT_CONFIGURED", "BAD_BASE_URL"):
            return e
        # Petiht answered without JSON, or the bridge's own PETIHT_ERROR; a 404 or 401 here is a silent fallback.
        if (code == "PETIHT_ERROR" or (e.extra or {}).get("answer") == "not-json" or code == "NOT_FOUND"
                or e.status in (401, 404) or e.code == "NOT_SIGNED_IN"):
            return PetihtError("TRY_AGAIN", TRY_AGAIN, e.status, {"field": "form"})
        if code in RATE_CODES or e.status == 429:
            return PetihtError("RATE_LIMITED", message, e.status, {"field": "form", "reason": code or "rate_limited"})
        return PetihtError("SIGNUP_REFUSED", message, e.status, {"field": FIELD_FOR.get(code, "form"), "reason": code or "refused"})

    def _pending_client(self) -> PetihtClient:
        token = self.store.credentials().get("pendingToken")
        if not token:
            raise PetihtError("BAD_REQUEST", "Create your account first, or sign in.", extra={"field": "form"})
        return self._make_client(signed=False, token=token)

    def _activation_error(self, e: PetihtError, field: str) -> PetihtError:
        code = str((e.extra or {}).get("error_code") or "")
        if e.code in ("PETIHT_UNREACHABLE", "PETIHT_TIMEOUT"):
            return e
        if e.status == 429 or code in RATE_CODES:
            return PetihtError("RATE_LIMITED", e.message, e.status, {"field": "form"})
        if e.status == 401 or e.code == "NOT_SIGNED_IN":
            # The bridge did not take the new account's token: forget it, so the page goes back to Sign in.
            self.store.update_credentials(pendingToken=None, pendingUser=None, pendingUserId=None)
            return PetihtError("NOT_SIGNED_IN", "You are signed out of Petiht. Sign in again in Settings.", e.status, {"field": "form"})
        if e.status == 404 or code in ("NOT_FOUND", "PETIHT_ERROR") or (e.extra or {}).get("answer") == "not-json":
            return PetihtError("TRY_AGAIN", TRY_AGAIN, e.status, {"field": "form"})
        return PetihtError("ACTIVATION_REFUSED", e.message, e.status, {"field": field})

    def activate(self, code: Any) -> dict[str, Any]:
        if not isinstance(code, str) or not CODE_RE.match(code.strip()):
            raise PetihtError("BAD_REQUEST", "Enter the code from the email.", extra={"field": "code"})
        client = self._pending_client()
        try:
            client.post("auth/activation", {"code": code.strip()}, timeout=30)
        except PetihtError as e:
            raise self._activation_error(e, "code") from None
        c = self.store.credentials()
        self.store.update_credentials(token=c.get("pendingToken"), username=c.get("pendingUser"), userId=c.get("pendingUserId"),
                                      pendingToken=None, pendingUser=None, pendingUserId=None)
        return {**self.status(), "welcome": True}

    def resend_activation(self) -> dict[str, Any]:
        client = self._pending_client()
        try:
            client.post("auth/activation_resend", {}, timeout=30)
        except PetihtError as e:
            raise self._activation_error(e, "form") from None
        return {**self.status(), "resent": True}

    def sign_out(self) -> dict[str, Any]:
        c = self.store.credentials()
        if c.get("token") or c.get("pendingToken"):
            try:
                # Ends the session on Petiht too (also a new account's, before its activation); the local token goes whatever happens.
                client = self._make_client() if c.get("token") else self._make_client(signed=False, token=c["pendingToken"])
                client.post("auth/signout", {}, timeout=10)
            except PetihtError:
                pass
        self.store.update_credentials(token=None, username=None, userId=None, pendingToken=None, pendingUser=None, pendingUserId=None)
        self._pending = None
        return self.status()
