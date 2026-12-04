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
    assert names[:5] == ["petiht_credits", "petiht_restore_photo", "petiht_make_video", "petiht_job_status", "petiht_list_creations"]
    assert {"petiht_plan_content", "petiht_make_plan", "petiht_list_drafts", "petiht_post_draft"} <= set(names)
    assert {"petiht_run_due_schedules", "petiht_schedule_notes_sent"} <= set(names)


def test_credits(mcp):
    err, out = mcp.tool("petiht_credits")
    assert not err and out == {"credits": 500.0, "videoCredits": 500.0, "username": USERNAME}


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
    # With the bridge (default) nothing needs configuring: the user only has to sign in.
    assert err and out["code"] == "NOT_SIGNED_IN" and "Kiro Crew dashboard" in out["message"]


def test_bad_inputs(mcp, tmp_path):
    err, out = mcp.tool("petiht_restore_photo", photo_path=str(tmp_path / "missing.jpg"))
    assert err and "no file" in out["message"]
    bad = tmp_path / "notes.txt"
    bad.write_text("hello")
    err, out = mcp.tool("petiht_restore_photo", photo_path=str(bad))
    assert err and out["code"] == "BAD_IMAGE"
    assert mcp.rpc("tools/call", {"name": "rm_rf", "arguments": {}})["error"]["code"] == -32602
    assert mcp.rpc("no/such")["error"]["code"] == -32601


def test_content_crew_tools(mcp, fake, data_dir):
    import time

    st = Studio(data_dir)
    st.save_brandkit({"name": "Boutik Lakay", "slogan": "Bèl kalite."})
    st.close()
    err, plan = mcp.tool("petiht_plan_content", request="2 photos and 1 short video for Boutik Lakay")
    assert not err and plan["total_credits"] == 2 * 8 + 55 and len(plan["items"]) == 3
    assert "confirm_total=71" in plan["how_to_confirm"]
    assert fake.calls("ai/goat/generate-image") == [] and fake.calls("ai/petiht-pro/generate") == []
    err, out = mcp.tool("petiht_make_plan", plan_id=plan["plan_id"])
    assert err and out["code"] == "CONFIRM_TOTAL_REQUIRED" and out["extra"]["total"] == 71.0
    err, out = mcp.tool("petiht_make_plan", plan_id=plan["plan_id"], confirm_total=70)
    assert err and out["code"] == "PRICE_CHANGED"
    assert fake.calls("ai/goat/generate-image") == []
    # The agent may write the items itself.
    err, own = mcp.tool("petiht_plan_content", title="Agent week", items=[{"tool": "photo", "prompt": "A shop sign", "captionHt": "Nou louvri!"}])
    assert not err and own["total_credits"] == 8.0 and own["items"][0]["captionHt"] == "Nou louvri!"
    err, out = mcp.tool("petiht_make_plan", plan_id=own["plan_id"], confirm_total=8)
    assert not err and out["items"][0]["status"] == "making"
    for _ in range(300):
        err, ds = mcp.tool("petiht_list_drafts")
        if ds["drafts"]:
            break
        time.sleep(0.03)
    [d] = ds["drafts"]
    assert d["caption"] == "Nou louvri!" and d["status"] == "draft" and d["file"] and not d["previewed_in_page"]
    err, out = mcp.tool("petiht_post_draft", draft_id=d["draft_id"])
    assert not err and out["posted"] is False and out["preview"]["caption"] == "Nou louvri!" and fake.posts == []
    err, out = mcp.tool("petiht_post_draft", draft_id=d["draft_id"], confirm_post=True, caption="Nou louvri")
    assert err and out["code"] == "NOT_PREVIEWED" and fake.posts == []
    err, out = mcp.tool("petiht_post_draft", draft_id=d["draft_id"], confirm_post=True, caption="Nou louvri!")
    assert not err and out["posted"] is True and len(fake.posts) == 1
    err, out = mcp.tool("petiht_post_draft", draft_id=d["draft_id"], confirm_post=True, caption="Nou louvri!")
    assert err and out["code"] == "ALREADY_POSTED" and len(fake.posts) == 1


def test_writers_room_tools(mcp, fake, data_dir):
    import time

    from test_room import series

    fake.write_varies = True
    st = Studio(data_dir, poll_scale=0.0)
    rid = st.rooms.create(series(st))["id"]
    st.close()
    err, rooms = mcp.tool("petiht_room_list")
    assert not err and [r["id"] for r in rooms["rooms"]] == [rid]
    err, r = mcp.tool("petiht_room_get", room_id=rid)
    assert not err and r["word_budget"] == 27 and len(r["outlines"]) == 10 and r["bible"]["characters"][0]["tag"] == "@Grann"
    err, r = mcp.tool("petiht_room_save_bible", room_id=rid, logline="Yon fanmi, yon lakou, yon sekrè.", rules=["@Grann pa janm kite Jakmel."])
    assert not err and r["bible"]["logline"].startswith("Yon fanmi")
    err, r = mcp.tool("petiht_room_save_outlines", room_id=rid, outlines=[{"n": 1, "idea": "@Grann ak @Lili nan mache a."}])
    assert not err and r["outlines"][0]["idea"].startswith("@Grann ak @Lili")
    err, chk = mcp.tool("petiht_room_check", room_id=rid)
    assert not err and any(i["code"] == "UNKNOWN_TAG" and i["n"] == 1 for i in chk["issues"])
    mcp.tool("petiht_room_save_outlines", room_id=rid, outlines=[{"n": 1, "idea": "@Grann nan mache a."}])
    err, w = mcp.tool("petiht_room_write", room_id=rid, episodes=[1, 2])
    assert not err and "free" in w["message"]
    for _ in range(300):
        err, r = mcp.tool("petiht_room_get", room_id=rid)
        if all(o["status"] == "written" for o in r["outlines"][:2]):
            break
        time.sleep(0.03)
    assert [o["status"] for o in r["outlines"][:2]] == ["written", "written"] and r["outlines"][0]["lines"]
    assert fake.calls("ai/telenovela/episode-generate") == []  # agents never make a paid video
    tools = {t["name"]: t for t in mcp.rpc("tools/list")["result"]["tools"]}
    assert not any("confirm" in json.dumps(tools[n]["inputSchema"]) for n in tools if n.startswith("petiht_room_"))
