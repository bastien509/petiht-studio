"""R11: the MCP server, as Kiro Crew runs it: a subprocess speaking JSON-RPC on stdio."""
import json
import os
import subprocess
import sys
import time

import pytest

from conftest import API_KEY, API_SECRET, APP_ROOT, PASSWORD, USERNAME
from studio.service import Studio
from test_jobs import JPEG


class Mcp:
    def __init__(self, data_dir):
        # No PYTHONIOENCODING: the server must speak UTF-8 on its own, as kiro-cli spawns it.
        env = {k: v for k, v in os.environ.items() if k not in ("PYTHONIOENCODING", "PYTHONUTF8")}
        env.update({"PETIHT_STUDIO_DATA": str(data_dir), "PETIHT_STUDIO_POLL_SCALE": "0"})
        self.p = subprocess.Popen([sys.executable, str(APP_ROOT / "backend" / "mcp_server.py")], stdin=subprocess.PIPE,
                                  stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=env, text=True, encoding="utf-8")
        self.n = 0

    def rpc(self, method, params=None):
        self.n += 1
        self.p.stdin.write(json.dumps({"jsonrpc": "2.0", "id": self.n, "method": method, "params": params or {}}) + "\n")
        self.p.stdin.flush()
        line = self.p.stdout.readline()
        msg = json.loads(line)
        assert msg["id"] == self.n
        return msg

    def tool(self, name, **args):
        r = self.rpc("tools/call", {"name": name, "arguments": args})["result"]
        return r["isError"], json.loads(r["content"][0]["text"])

    def close(self):
        self.p.stdin.close()
        self.p.wait(timeout=10)
        return self.p.stderr.read()


@pytest.fixture()
def mcp(fake, data_dir):
    st = Studio(data_dir)
    st.account.save_settings(baseUrl=fake.base_url, apiKey=API_KEY, apiSecret=API_SECRET)
    st.account.sign_in(USERNAME, PASSWORD)
    st.close()
    m = Mcp(data_dir)
    m.rpc("initialize", {"protocolVersion": "2024-11-05", "capabilities": {}, "clientInfo": {"name": "test", "version": "0"}})
    m.p.stdin.write(json.dumps({"jsonrpc": "2.0", "method": "notifications/initialized"}) + "\n")
    m.p.stdin.flush()
    yield m
    stderr = m.close()
    for s in (API_KEY, API_SECRET, PASSWORD):
        assert s not in stderr


@pytest.fixture()
def photo_file(tmp_path):
    p = tmp_path / "grann.jpg"
    p.write_bytes(JPEG)
    return str(p)


def test_lists_the_five_tools(mcp):
    tools = mcp.rpc("tools/list")["result"]["tools"]
    names = [t["name"] for t in tools]
    assert "Kreyòl" in next(t for t in tools if t["name"] == "petiht_make_video")["description"]  # UTF-8 on the wire
    assert names == ["petiht_credits", "petiht_restore_photo", "petiht_make_video", "petiht_job_status", "petiht_list_creations"]


def test_credits(mcp):
    err, out = mcp.tool("petiht_credits")
    assert not err and out == {"videoCredits": 500.0, "username": USERNAME}


def test_paid_tool_without_confirm_price_spends_nothing(mcp, fake, photo_file):
    err, out = mcp.tool("petiht_restore_photo", photo_path=photo_file)
    assert not err and out["started"] is False and out["price_credits"] == 21.0 and out["price_usd"] == 0.21
    assert "confirm_price=21" in out["how_to_confirm"]
    err, out = mcp.tool("petiht_make_video", prompt="Yon ti videyo", duration=10, resolution="720p")
    assert not err and out["started"] is False and out["price_credits"] == 124.0
    assert fake.calls("ai/goat/upload") == [] and fake.calls("ai/quick-post/generate") == []
    assert fake.calls("ai/petiht-pro/generate") == []
    assert fake.video_credits == 500.0


def test_wrong_confirm_price_spends_nothing(mcp, fake, photo_file):
    err, out = mcp.tool("petiht_restore_photo", photo_path=photo_file, confirm_price=1)
    assert err and out["code"] == "PRICE_CHANGED" and out["extra"]["price"] == 21.0
    err, out = mcp.tool("petiht_make_video", prompt="x", duration=5, resolution="360p", confirm_price=40)
    assert err and out["code"] == "PRICE_CHANGED" and out["extra"]["price"] == 41.0
    assert fake.calls("ai/quick-post/generate") == [] and fake.calls("ai/petiht-pro/generate") == []


def test_confirmed_restore_runs_and_shows_in_the_gallery(mcp, fake, photo_file, data_dir):
    err, out = mcp.tool("petiht_restore_photo", photo_path=photo_file, confirm_price=21)
    assert not err and out["started"] is True
    jid = out["job_id"]
    for _ in range(300):
        err, st = mcp.tool("petiht_job_status", job_id=jid)
        if st["state"] not in ("queued", "uploading", "checking-price", "generating", "polling", "downloading"):
            break
        time.sleep(0.02)
    assert st["state"] == "done" and len(st["files"]) == 1
    assert os.path.dirname(st["files"][0]) == str(data_dir / "creations")
    err, lst = mcp.tool("petiht_list_creations", filter="photos")
    assert lst["items"][0]["file"] == st["files"][0]
    # The dashboard backend sees the same creation.
    page = Studio(data_dir)
    assert page.creations.list("photos")["items"][0]["source"] == "mcp"
    page.close()
    assert len(fake.calls("ai/quick-post/generate")) == 1


def test_not_set_up_says_so(fake, tmp_path):
    m = Mcp(tmp_path / "empty")
    m.rpc("initialize", {})
    err, out = m.tool("petiht_credits")
    m.close()
    assert err and out["code"] == "NOT_CONFIGURED" and "Kiro Crew dashboard" in out["message"]


def test_bad_inputs(mcp, tmp_path):
    err, out = mcp.tool("petiht_restore_photo", photo_path=str(tmp_path / "missing.jpg"))
    assert err and "no file" in out["message"]
    bad = tmp_path / "notes.txt"
    bad.write_text("hello")
    err, out = mcp.tool("petiht_restore_photo", photo_path=str(bad))
    assert err and out["code"] == "BAD_IMAGE"
    assert mcp.rpc("tools/call", {"name": "rm_rf", "arguments": {}})["error"]["code"] == -32602
    assert mcp.rpc("no/such")["error"]["code"] == -32601
