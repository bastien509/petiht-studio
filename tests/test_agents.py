"""The Kiro Crew agent specs the app ships: listed in app.json, valid, and their prompts keep rules 9 and 10."""
import json
import subprocess
from pathlib import Path

import pytest

from conftest import APP_ROOT

MANIFEST = json.loads((APP_ROOT / "app.json").read_text(encoding="utf-8"))
KIRO_PY = Path("C:/Program Files/KiroCrew/resources/backend-dist/kirocrew-backend/python.exe")
SPECS = [APP_ROOT / a for a in MANIFEST.get("agents", [])]
OWN_TOOLS = {"@petiht-studio:petiht-studio", "@kirocrew-core/memory_recall"}


def test_agents_are_listed_and_exist():
    assert "agents/petiht-content-crew.json" in MANIFEST["agents"]
    for p in SPECS:
        assert p.is_file(), p


@pytest.mark.parametrize("path", SPECS, ids=lambda p: p.stem)
def test_spec_shape_and_tools(path):
    spec = json.loads(path.read_text(encoding="utf-8"))
    assert spec["name"] == path.stem and spec["description"] and spec["prompt"]
    # Only the app's own MCP server and Kiro Crew's memory recall: no shell, no files, no web.
    assert set(spec["tools"]) <= OWN_TOOLS and "@petiht-studio:petiht-studio" in spec["tools"]
    assert spec.get("includeMcpJson") is False and spec.get("mcpServers") == {}


def test_content_crew_prompt_keeps_the_rules():
    p = json.loads((APP_ROOT / "agents" / "petiht-content-crew.json").read_text(encoding="utf-8"))["prompt"]
    for must in ("TOTAL", "confirm_total", "ONE clear yes", "Never post on your own", "exact caption", "sum of Petiht's prices"):
        assert must in p, must


@pytest.mark.skipif(not KIRO_PY.exists(), reason="Kiro Crew is not installed here")
@pytest.mark.parametrize("path", SPECS, ids=lambda p: p.stem)
def test_kiro_crew_validates_the_spec(path):
    r = subprocess.run([str(KIRO_PY), "-s", "-m", "kiro_crew", "agent", "validate", str(path)], capture_output=True, text=True, timeout=120)
    assert r.returncode == 0 and "0 problem(s)" in r.stdout, r.stdout + r.stderr


@pytest.mark.parametrize("name", ["petiht-writer", "petiht-director", "petiht-kreyol-coach"])
def test_writers_room_agents_keep_the_rules(name):
    assert f"agents/{name}.json" in MANIFEST["agents"]
    p = json.loads((APP_ROOT / "agents" / f"{name}.json").read_text(encoding="utf-8"))["prompt"]
    for must in ("never start a paid video", "one total the user confirms", "at most 4 characters", "word budget", "petiht_room_get",
                 "memory_recall"):
        assert must in p, (name, must)
    assert "petiht_make_plan" not in p and "confirm_price" not in p  # no paid tool in their job
