"""Buy AI credits, Get Pro, Add money: one-time links to the Petiht portal (spec petiht-portal).

Payment stays on petiht.com (security rule 20). For each click the app asks Petiht for a new
link (``studio/portal_link``), checks it is the Petiht portal's sign-in address, and opens it at
once in the user's default browser. The link carries a one-time sign-in code, so it is never
logged, stored, returned to the page or put in an error (rule 21); the answer is only
``{opened, target}``. In demo mode (a loopback API address) nothing is opened (rules 19, 22).
"""
from __future__ import annotations

import os
import re
import urllib.parse
import webbrowser
from typing import Any, Callable

from .petiht import PetihtClient, PetihtError, _is_loopback
from .store import DataStore

TARGETS = ("credits", "pro", "topup", "dashboard")
LINK_PREFIX = "https://petiht.com/portal/studio-login"
LINK_MAX = 1000
_PRINTABLE = re.compile(r"[\x21-\x7e]+")
TOO_MANY = "Too many tries. Wait a few minutes."
TRY_AGAIN = "Try again in a moment."


def check_link(url: Any) -> bool:
    """True only for https://petiht.com/portal/studio-login?... (rule 22)."""
    if not isinstance(url, str) or not url or len(url) > LINK_MAX or not _PRINTABLE.fullmatch(url):
        return False
    if not url.startswith(LINK_PREFIX):
        return False
    try:
        p = urllib.parse.urlsplit(url)
    except ValueError:
        return False
    return p.scheme == "https" and p.netloc == "petiht.com" and p.path == "/portal/studio-login" and not p.fragment


def _open_in_browser(url: str) -> bool:
    if os.environ.get("PETIHT_STUDIO_NO_OPEN"):  # tests and the smoke run: never open a browser (rule 23)
        return False
    return bool(webbrowser.open(url, new=2))


class Portal:
    def __init__(self, store: DataStore, make_client: Callable[..., PetihtClient],
                 open_url: Callable[[str], bool] | None = None) -> None:
        self.store = store
        self._make_client = make_client
        self.open_url = open_url or _open_in_browser
        # Tests only: open (into the injected opener) although the fake Petiht is on loopback.
        self.open_in_demo = False

    def _demo(self) -> bool:
        host = (urllib.parse.urlsplit(self.store.settings()["baseUrl"]).hostname or "").lower()
        return _is_loopback(host)

    def open(self, to: Any) -> dict[str, Any]:
        if not isinstance(to, str) or to not in TARGETS:
            raise PetihtError("BAD_REQUEST", "'to' must be credits, pro, topup or dashboard.")
        client = self._make_client()
        try:
            answer = client.post("studio/portal_link", {"to": to}, timeout=15)
        except PetihtError as e:
            raise self._error(e) from None
        data = answer.get("data") if isinstance(answer.get("data"), dict) else {}
        url = data.get("url")
        target = data.get("target") if data.get("target") in TARGETS else to
        try:
            if not check_link(url):
                raise PetihtError("PORTAL_LINK_REFUSED", "Petiht sent a link this app does not open. Try again in a moment.")
            if self._demo() and not self.open_in_demo:
                return {"opened": False, "demo": True, "target": target}
            try:
                opened = self.open_url(url)
            except Exception:  # noqa: BLE001: the browser's own error may quote the link
                opened = False
            if not opened:
                raise PetihtError("BROWSER_FAILED", "Your browser could not be opened. Try again.")
            return {"opened": True, "target": target}
        finally:
            url = None
            data.clear()
            answer.clear()

    @staticmethod
    def _error(e: PetihtError) -> PetihtError:
        if e.status == 429 or e.code == "RATE_LIMITED" or (e.extra or {}).get("error_code") == "RATE_LIMITED":
            return PetihtError("TOO_MANY_LINKS", TOO_MANY, 429)
        if e.code in ("NOT_SIGNED_IN", "NOT_CONFIGURED", "PETIHT_UNREACHABLE", "PETIHT_TIMEOUT", "BAD_API_KEY"):
            return e
        if e.status == 401:
            return PetihtError("NOT_SIGNED_IN", "You are signed out of Petiht. Sign in again in Settings.", 401)
        return PetihtError("TRY_AGAIN", TRY_AGAIN, e.status)

    def plan(self) -> dict[str, Any]:
        """The Pro status (packages/status). No amounts: the app shows no prices of its own (rule 20)."""
        d = self._make_client().get("packages/status").get("data") or {}
        is_pro = d.get("is_pro") is True or str(d.get("is_pro")).strip().lower() in ("1", "true")
        name = d.get("package_name")
        return {"isPro": is_pro, "packageName": str(name)[:80] if is_pro and isinstance(name, str) and name.strip() else None}
