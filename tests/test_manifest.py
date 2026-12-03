"""R1: the manifest has the shape of the Kiro Crew App Kit (as in Dokiman Desk and the built-ins)."""
import json
import re
import struct

from conftest import APP_ROOT

MANIFEST = json.loads((APP_ROOT / "app.json").read_text(encoding="utf-8"))
HOST_MODULES = {"react", "react-dom", "react/jsx-runtime", "lucide-react", "@kirocrew/app-sdk", "@kirocrew/app-sdk/ui"}


def test_identity_and_flags():
    assert MANIFEST["name"] == "petiht-studio"
    assert MANIFEST["displayName"] == "Petiht Studio"
    assert MANIFEST["author"] == "Petit Sebastien"
    assert MANIFEST["license"] == "MIT"
    assert MANIFEST["defaultEnabled"] is False
    assert MANIFEST["permissions"] == {"api": ["/apps/petiht-studio/api", "/api/artifacts"], "network": True, "cron": True}


def test_backend_page_and_mask():
    assert MANIFEST["backend"] == {"entryPoint": "backend/server.py", "port": "auto", "healthCheck": "/health"}
    assert MANIFEST["ui"]["entry"] == "dist/index.mjs"
    assert MANIFEST["ui"]["pages"][0]["route"] == "/apps/petiht-studio"
    # The whole credentials folder is masked from other sandboxed processes (a directory entry).
    assert MANIFEST["credentialMasks"] == ["credentials/"]


def test_mcp_server_entry():
    entry = MANIFEST["mcpServers"]["petiht-studio"]
    # Bare "python" is rewritten by Kiro Crew to its own interpreter; the relative .py is anchored to the app root.
    assert entry == {"command": "python", "args": ["backend/mcp_server.py"]}
    assert (APP_ROOT / "backend" / "mcp_server.py").is_file()


def test_referenced_files_exist():
    assert (APP_ROOT / MANIFEST["backend"]["entryPoint"]).is_file()
    icon = (APP_ROOT / MANIFEST["iconPath"]).read_bytes()
    assert icon[:8] == b"\x89PNG\r\n\x1a\n"
    w, h = struct.unpack(">II", icon[16:24])
    assert (w, h) == (256, 256)


def test_bundle_imports_only_host_modules():
    bundle = APP_ROOT / "ui" / MANIFEST["ui"]["entry"]
    assert bundle.is_file(), "run npm run build in ui/"
    src = bundle.read_text(encoding="utf-8")
    imported = set(re.findall(r'^import [^;]*? from "([^"]+)"', src, flags=re.M))
    imported |= set(re.findall(r'^import "([^"]+)"', src, flags=re.M))
    assert imported and imported <= HOST_MODULES, imported - HOST_MODULES


def test_backend_is_stdlib_only():
    banned = ("import requests", "from requests", "openai", "anthropic", "import aiohttp", "import httpx")
    for p in (APP_ROOT / "backend").rglob("*.py"):
        text = p.read_text(encoding="utf-8")
        for b in banned:
            assert b not in text, f"{b} in {p.name}"
        # Petiht calls only in studio/petiht.py; studio/gateway.py talks only to Kiro Crew's own loopback
        # gateway, after the origin proof (rule 13, tests/test_share.py).
        if p.name not in ("petiht.py", "gateway.py"):
            assert "urllib.request" not in text, f"outbound HTTP outside studio/petiht.py and studio/gateway.py: {p.name}"


def test_no_secret_files_committed():
    assert "data/" in (APP_ROOT / ".gitignore").read_text(encoding="utf-8").splitlines()
    for p in APP_ROOT.rglob("petiht.json"):
        assert ".venv" in p.parts or "node_modules" in p.parts, f"credential file in the repo: {p}"
