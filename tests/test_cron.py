"""scheduled-drops SD2.1, SD2.9, SD4.2: the cron script against the real MCP server, and Kiro Crew's own checks."""
import json
import subprocess
import time

import pytest
from conftest import APP_ROOT
from studio.service import Studio
from test_agents import KIRO_PY
from test_mcp import mcp  # noqa: F401  (fixture: the MCP server as a subprocess, signed in to the fake)
from test_schedules import due_soon

import cron_drops

MANIFEST = json.loads((APP_ROOT / "app.json").read_text(encoding="utf-8"))


class Ctx:
    """Stands in for Kiro Crew's ScriptContext: call_tool goes to the real MCP subprocess."""

    def __init__(self, mcp, fail_notify=False):
        self.mcp, self.fail_notify = mcp, fail_notify
        self.notes, self.calls = [], []

    def call_tool(self, server, tool, args):
        assert server == "petiht-studio:petiht-studio"
        self.calls.append((tool, args))
        err, out = self.mcp.tool(tool, **args)
        if err:
            raise RuntimeError(f"MCP tool error: {json.dumps(out)}")
        return json.dumps(out)

    def notify(self, text, **kw):
        if self.fail_notify:
            raise RuntimeError("notify() failed: gateway down")
        self.notes.append((kw.get("title"), text))
        return {"ok": True}


def run(ctx):
    cron_drops.run(ctx, sleep=lambda s: time.sleep(0.05), wait_seconds=20)


def schedule(data_dir, **over):
    st = Studio(data_dir, poll_scale=0.0)
    try:
        return due_soon(st, **over)
    finally:
        st.close()


def test_the_manifest_declares_the_cron():
    [c] = MANIFEST["crons"]
    assert c["script"] == "backend/cron_drops.py:run" and c["every"] == 900 and c["enabled"] is True
    assert c["timeout_secs"] >= c["timeout"] + 5 and c["timeout"] > cron_drops.WAIT_SECONDS
    assert MANIFEST["permissions"]["cron"] is True
    assert (APP_ROOT / "backend" / "cron_drops.py").is_file()


def test_a_quiet_check_sends_nothing_and_calls_no_paid_endpoint(mcp, fake):  # noqa: F811
    ctx = Ctx(mcp)
    run(ctx)
    assert ctx.notes == [] and [t for t, _ in ctx.calls] == ["petiht_run_due_schedules"]
    assert fake.calls("ai/goat/generate-image") == [] and fake.calls("ai/petiht-pro/generate") == []


def test_a_due_run_is_made_and_the_phone_is_told_once(mcp, fake, data_dir):  # noqa: F811
    sid = schedule(data_dir)
    ctx = Ctx(mcp)
    run(ctx)
    assert ctx.notes == [("Petiht Studio", "Monday promo: your photo is ready. Open Petiht Studio to preview it and post it.")]
    assert len(fake.calls("ai/goat/generate-image")) == 1 and fake.posts == []
    assert ("petiht_schedule_notes_sent", {"run_ids": [ctx.calls[-1][1]["run_ids"][0]]}) == ctx.calls[-1]
    st = Studio(data_dir, poll_scale=0.0)
    try:
        s = st.schedules.get(sid)
        assert s["runs"][0]["state"] == "drafted" and s["runs"][0]["notified"] is True
        assert st.schedules.list()["lastCheck"]
    finally:
        st.close()
    again = Ctx(mcp)
    run(again)
    assert again.notes == [] and len(fake.calls("ai/goat/generate-image")) == 1


def test_a_capped_run_is_told_and_spends_nothing(mcp, fake, data_dir):  # noqa: F811
    schedule(data_dir)
    fake.image_cost_agc = 50.0
    ctx = Ctx(mcp)
    run(ctx)
    assert len(ctx.notes) == 1 and "above your cap of 10 per run. Nothing was spent." in ctx.notes[0][1]
    assert fake.calls("ai/goat/generate-image") == []


def test_a_note_kiro_crew_did_not_take_is_sent_next_time(mcp, fake, data_dir):  # noqa: F811
    schedule(data_dir)
    fake.image_cost_agc = 50.0
    with pytest.raises(RuntimeError):
        run(Ctx(mcp, fail_notify=True))
    ctx = Ctx(mcp)
    run(ctx)
    assert len(ctx.notes) == 1 and "Nothing was spent" in ctx.notes[0][1]


@pytest.mark.skipif(not KIRO_PY.exists(), reason="Kiro Crew is not installed here")
def test_kiro_crew_accepts_the_manifest_and_the_cron_script():
    code = (
        "import json, sys; from pathlib import Path\n"
        "from kiro_crew.apps.manifest import AppManifest\n"
        "from kiro_crew.mcp_cron_vet import _vet_script_contents\n"
        "root = Path(sys.argv[1])\n"
        "m = AppManifest.from_dict(json.loads((root / 'app.json').read_text(encoding='utf-8')))\n"
        "errors = m.validate(root)\n"
        "scan = _vet_script_contents((root / 'backend' / 'cron_drops.py').read_text(encoding='utf-8'))\n"
        "print(json.dumps({'errors': errors, 'scan': scan, 'crons': [c.name for c in m.crons]}))\n"
    )
    r = subprocess.run([str(KIRO_PY), "-s", "-c", code, str(APP_ROOT)], capture_output=True, text=True, timeout=120)
    assert r.returncode == 0, r.stderr
    out = json.loads(r.stdout.strip().splitlines()[-1])
    assert out == {"errors": [], "scan": None, "crons": ["petiht-drops"]}, out
