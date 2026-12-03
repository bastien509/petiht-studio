"""Smoke run of the real backend and MCP server processes, outside the gateway.

Starts the fake Petiht (tests/fake_petiht.py, loopback only), then ``backend/server.py``
as a child process with a throwaway data folder and a random proxy secret, signs
requests the way the gateway does (X-KiroCrew-Proxy v1), and runs the main flow:
settings, sign-in, credits, routing, quote, an unconfirmed job (refused), a confirmed
restore to done, the gallery, the media bytes. Then it starts ``backend/mcp_server.py``
and checks the paid tool refuses without confirm_price. Prints JSON results.
Never touches petiht.com.

Run it with Kiro Crew's bundled Python to test the interpreter the gateway uses:
  "C:\\Program Files\\KiroCrew\\resources\\backend-dist\\kirocrew-backend\\python.exe" tools/smoke_run.py
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

APP = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(APP / "tests"))
from fake_petiht import FakePetiht  # noqa: E402

KEY, SECRET, USER, PASSWORD = "smoke-key-" + secrets.token_hex(8), "smoke-secret-" + secrets.token_hex(16), "smoketest", "Smoke-" + secrets.token_hex(6)
JPEG = b"\xff\xd8\xff\xe0" + b"smoke" * 50


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def main() -> int:
    fake = FakePetiht(api_key=KEY, api_secret=SECRET, username=USER, password=PASSWORD)
    fake.start()
    proxy = secrets.token_hex(32)
    port = free_port()
    data = tempfile.mkdtemp(prefix="petiht-studio-smoke-")
    env = {**os.environ, "PORT": str(port), "KIROCREW_PROXY_SECRET": proxy, "PETIHT_STUDIO_DATA": data, "PETIHT_STUDIO_NO_OPEN": "1"}
    # Backend output goes to a file: an unread pipe fills up (about 4 KB on Windows) and then
    # blocks every request on the logging lock, which the first smoke run hit.
    log_path = Path(data) / "backend.log"
    log_file = open(log_path, "wb")
    proc = subprocess.Popen([sys.executable, str(APP / "backend" / "server.py")], env=env, stdout=log_file, stderr=subprocess.STDOUT)
    base = f"http://127.0.0.1:{port}"

    def call(method: str, path: str, body: object | None = None, sign: bool = True) -> tuple[int, object]:
        raw = json.dumps(body).encode() if body is not None else b""
        req = urllib.request.Request(base + path, data=raw if method == "POST" else None, method=method)
        req.add_header("Content-Type", "application/json")
        if sign:
            ts = str(int(time.time()))
            msg = f"{ts}:{method}:{path}:{hashlib.sha256(raw).hexdigest()}"
            req.add_header("X-KiroCrew-Proxy", f"{ts}:{hmac.new(proxy.encode(), msg.encode(), hashlib.sha256).hexdigest()}")
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                b = r.read()
                return r.status, (json.loads(b) if r.headers.get("Content-Type", "").startswith("application/json") else len(b))
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read())

    steps: dict[str, object] = {"python": sys.version.split()[0], "interpreter": sys.executable}
    try:
        for _ in range(100):
            try:
                steps["health"] = call("GET", "/health", sign=False)[1]
                break
            except OSError:
                time.sleep(0.1)
        else:
            raise SystemExit("backend did not start")
        steps["unsigned /api/status"] = call("GET", "/api/status", sign=False)[0]
        steps["settings"] = call("POST", "/api/settings", {"baseUrl": fake.base_url, "apiKey": KEY, "apiSecret": SECRET})[1]
        steps["sign in"] = call("POST", "/api/signin", {"usernameEmail": USER, "password": PASSWORD})[1]
        steps["credits"] = call("GET", "/api/credits")[1]
        steps["route (ht)"] = call("POST", "/api/route", {"text": "fè yon videyo 10 segonn pou boutik mwen"})[1]["tool"]
        photo = call("POST", "/api/photos", {"name": "grann.jpg", "dataBase64": base64.b64encode(JPEG).decode()})[1]
        steps["quote restore"] = call("POST", "/api/quote", {"tool": "restore"})[1]
        steps["job without confirmation"] = call("POST", "/api/jobs", {"tool": "restore", "spec": {"photoId": photo["photoId"]}})
        job = call("POST", "/api/jobs", {"tool": "restore", "spec": {"photoId": photo["photoId"]}, "confirmPrice": 21})[1]["job"]
        for _ in range(300):
            j = call("GET", f"/api/jobs/{job['id']}")[1]["job"]
            if not j["active"]:
                break
            time.sleep(0.5)
        steps["confirmed job"] = {"state": j["state"], "price": j["price"]}
        items = call("GET", "/api/creations?filter=photos")[1]["items"]
        steps["gallery photos"] = len(items)
        steps["media bytes"] = call("GET", f"/api/creations/{items[0]['id']}/file")[1] if items else None
        # Gallery media routes (R14) with this interpreter's Pillow.
        try:
            import PIL  # noqa: F401
            steps["pillow"] = PIL.__version__
        except ImportError:
            steps["pillow"] = None
        cid = items[0]["id"]
        for which in ("thumb", "full"):
            req = urllib.request.Request(base + f"/api/media/{cid}/{which}")
            ts = str(int(time.time()))
            msg = f"{ts}:GET:/api/media/{cid}/{which}:{hashlib.sha256(b'').hexdigest()}"
            req.add_header("X-KiroCrew-Proxy", f"{ts}:{hmac.new(proxy.encode(), msg.encode(), hashlib.sha256).hexdigest()}")
            with urllib.request.urlopen(req, timeout=30) as r:
                steps[f"media {which}"] = {"status": r.status, "type": r.headers.get("Content-Type"), "bytes": len(r.read())}
        steps["petiht generate calls"] = len(fake.calls("ai/quick-post/generate"))
        steps["header failures at fake Petiht"] = fake.header_failures

        # MCP server, same data folder.
        m = subprocess.Popen([sys.executable, str(APP / "backend" / "mcp_server.py")], env=env, stdin=subprocess.PIPE,
                             stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding="utf-8")
        def rpc(i, method, params):
            m.stdin.write(json.dumps({"jsonrpc": "2.0", "id": i, "method": method, "params": params}) + "\n")
            m.stdin.flush()
            return json.loads(m.stdout.readline())
        rpc(1, "initialize", {"protocolVersion": "2024-11-05"})
        steps["mcp tools"] = [t["name"] for t in rpc(2, "tools/list", {})["result"]["tools"]]
        p = Path(data) / "smoke.jpg"
        p.write_bytes(JPEG)
        r = rpc(3, "tools/call", {"name": "petiht_restore_photo", "arguments": {"photo_path": str(p)}})["result"]
        steps["mcp restore without confirm_price"] = json.loads(r["content"][0]["text"])
        steps["petiht generate calls after mcp"] = len(fake.calls("ai/quick-post/generate"))
        m.stdin.close()
        m.wait(timeout=10)
        mcp_err = m.stderr.read()

        proc.terminate()
        proc.wait(timeout=10)
        log_file.close()
        out = log_path.read_text(encoding="utf-8", errors="replace")
        creds = (Path(data) / "credentials" / "petiht.json").read_text(encoding="utf-8")
        steps["password in data folder"] = any(PASSWORD in f.read_text(encoding="utf-8", errors="replace") for f in Path(data).rglob("*.json"))
        steps["secret outside credentials/"] = any(
            SECRET in f.read_text(encoding="utf-8", errors="replace") for f in Path(data).rglob("*.json") if "credentials" not in f.parts)
        steps["credentials file keys"] = sorted(json.loads(creds))
        steps["secrets in backend log"] = any(s in out for s in (KEY, SECRET, PASSWORD))
        steps["secrets in mcp log"] = any(s in mcp_err for s in (KEY, SECRET, PASSWORD))
        steps["backend log lines"] = len(out.splitlines())
        print(json.dumps(steps, indent=2, ensure_ascii=False))
        ok = (
            steps["unsigned /api/status"] == 401
            and steps["confirmed job"]["state"] == "done"
            and steps["media thumb"]["status"] == 200
            and steps["media thumb"]["type"] == ("image/jpeg" if steps["pillow"] else "image/png")
            and steps["media full"]["type"] == "image/png"
            and steps["job without confirmation"][0] == 409
            and steps["petiht generate calls"] == 1
            and steps["petiht generate calls after mcp"] == 1
            and not steps["password in data folder"]
            and not steps["secret outside credentials/"]
            and not steps["secrets in backend log"]
            and not steps["secrets in mcp log"]
            and not fake.header_failures
        )
        print("smoke run:", "passed" if ok else "FAILED")
        return 0 if ok else 1
    finally:
        if proc.poll() is None:
            proc.terminate()
            proc.wait(timeout=10)
        if not log_file.closed:
            log_file.close()
        fake.stop()


if __name__ == "__main__":
    raise SystemExit(main())
