"""Kiro Crew's gateway, for saving a share page as an Artifact (family-archive FA5.3; rule 13).

Documented interfaces only:
- The gateway gives an enabled app's backend `KIROCREW_GATEWAY_ORIGIN`, `KIROCREW_PROXY_SECRET`
  and `KIROCREW_GATEWAY_ORIGIN_PROOF` = hex HMAC-SHA256(secret, origin). The secret is sent
  only to that origin, only when the proof matches and the origin is loopback.
- `POST <origin>/api/apps/petiht-studio/token` with header `X-App-Secret` → `{token, expires_in}`.
- `POST <origin>/api/artifacts?token=…` `{name, content, kind: "html", slug, tags, description}` → 201;
  `PATCH <origin>/api/artifacts/<slug>?token=…` to change one (`permissions.api` has `/api/artifacts`).
The secret and the token are never logged, returned or put in an error message.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Mapping

from .petiht import PetihtError

APP = "petiht-studio"
LOOPBACK = ("127.0.0.1", "localhost", "::1")


class Gateway:
    def __init__(self, env: Mapping[str, str] | None = None, timeout: float = 20.0) -> None:
        env = os.environ if env is None else env
        self._origin = (env.get("KIROCREW_GATEWAY_ORIGIN") or "").strip().rstrip("/")
        self._secret = env.get("KIROCREW_PROXY_SECRET") or ""
        self._proof = (env.get("KIROCREW_GATEWAY_ORIGIN_PROOF") or "").strip().lower()
        self._timeout = timeout
        self._token: tuple[str, float] | None = None

    def available(self) -> bool:
        if not self._origin or not self._secret or not self._proof:
            return False
        p = urllib.parse.urlsplit(self._origin)
        if p.scheme not in ("http", "https") or (p.hostname or "") not in LOOPBACK or p.path not in ("", "/") or p.query or p.username:
            return False
        want = hmac.new(self._secret.encode("utf-8"), self._origin.encode("utf-8"), hashlib.sha256).hexdigest()
        return hmac.compare_digest(want, self._proof)

    def _call(self, method: str, path: str, body: dict[str, Any] | None, headers: dict[str, str]) -> tuple[int, dict[str, Any]]:
        data = json.dumps(body).encode("utf-8") if body is not None else None
        req = urllib.request.Request(self._origin + path, data=data, method=method,
                                     headers={"Content-Type": "application/json", "Accept": "application/json", **headers})
        try:
            with urllib.request.urlopen(req, timeout=self._timeout) as r:  # noqa: S310 - loopback origin checked above
                raw = r.read(1 << 20)
                status = r.status
        except urllib.error.HTTPError as e:
            raw, status = e.read(1 << 16), e.code
        except (urllib.error.URLError, OSError, TimeoutError):
            raise PetihtError("GATEWAY_UNREACHABLE", "Kiro Crew did not answer. The page was still saved as a file.") from None
        try:
            out = json.loads(raw.decode("utf-8") or "{}")
        except ValueError:
            out = {}
        return status, out if isinstance(out, dict) else {}

    def _app_token(self) -> str:
        if self._token and self._token[1] > time.time():
            return self._token[0]
        status, out = self._call("POST", f"/api/apps/{APP}/token", {}, {"X-App-Secret": self._secret})
        tok = out.get("token")
        if status != 200 or not isinstance(tok, str) or not tok:
            raise PetihtError("GATEWAY_REFUSED", "Kiro Crew did not let Petiht Studio save artifacts. Make sure the app is enabled "
                                                 "and its permissions are approved. The page was still saved as a file.")
        ttl = out.get("expires_in") if isinstance(out.get("expires_in"), (int, float)) else 300
        self._token = (tok, time.time() + max(30.0, float(ttl) - 60.0))
        return tok

    def save_artifact(self, *, slug: str, name: str, html: str, tags: list[str], description: str) -> dict[str, Any]:
        if not self.available():
            raise PetihtError("GATEWAY_UNAVAILABLE", "Kiro Crew's artifacts are not reachable from here. The page was saved as a file.")
        q = "?" + urllib.parse.urlencode({"token": self._app_token()})
        body = {"name": name, "content": html, "kind": "html", "slug": slug, "tags": tags, "description": description}
        status, out = self._call("POST", "/api/artifacts" + q, body, {})
        if status == 409:  # this album's page was saved before: change it
            status, out = self._call("PATCH", f"/api/artifacts/{urllib.parse.quote(slug)}" + q,
                                     {k: body[k] for k in ("name", "content", "tags", "description")}, {})
        if status not in (200, 201):
            raise PetihtError("GATEWAY_REFUSED", f"Kiro Crew did not save the artifact (HTTP {status}). The page was still saved as a file.")
        return {"slug": str(out.get("slug") or slug), "name": name}
