"""Settings, sign-in, two-factor and sign-out (R3, R4).

The password goes once to Petiht's ``auth/signin`` and is dropped: it is a local
variable of ``sign_in`` and nothing else. Only the token and the username are kept,
in the masked credentials folder. ``status()`` is the only view the page gets:
``configured`` and ``signedIn`` booleans, the username, base URL and language.
"""
from __future__ import annotations

import platform
import re
import threading
import time
from typing import Any, Callable

from .petiht import DEFAULT_BASE_URL, PetihtClient, PetihtError, check_base_url, is_bridge
from .store import LANGS, DataStore

TWO_FACTOR_TTL = 600
KEY_RE = re.compile(r"^[\x21-\x7e]{8,256}$")  # printable, no spaces
TWO_FACTOR_FALLBACK = "Sign in with the Petiht app to finish two-factor sign-in."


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
            "mode": "account" if is_bridge(s["baseUrl"]) else "key",
            "signedIn": bool(c.get("token")),
            "username": c.get("username") if c.get("token") else None,
            "baseUrl": s["baseUrl"],
            "language": s["language"],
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
            token=token,
            username=str(user.get("user_name") or "")[:80] or None,
            userId=str(user.get("user_id") or "")[:20] or None,
        )
        return self.status()

    def sign_out(self) -> dict[str, Any]:
        c = self.store.credentials()
        if c.get("token"):
            try:
                # Ends the session on Petiht too; the local token is deleted whatever happens.
                self._make_client().post("auth/signout", {}, timeout=10)
            except PetihtError:
                pass
        self.store.update_credentials(token=None, username=None, userId=None)
        self._pending = None
        return self.status()
