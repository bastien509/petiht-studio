import sys
from pathlib import Path

import pytest

APP_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(APP_ROOT / "backend"))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from fake_petiht import FakePetiht  # noqa: E402

# Throwaway test values. They exist only in this file and in the fake server's memory.
API_KEY = "test-key-0123456789abcdef"
API_SECRET = "test-secret-fedcba9876543210-very-secret"
USERNAME = "manmanjo"
PASSWORD = "Kreyol-Pa-Bliye-2026!"


def pytest_configure(config):
    config.addinivalue_line("markers", "browser: needs Chrome or Edge and ui/node_modules")


@pytest.fixture()
def fake():
    f = FakePetiht(api_key=API_KEY, api_secret=API_SECRET, username=USERNAME, password=PASSWORD)
    f.start()
    yield f
    f.stop()


@pytest.fixture()
def data_dir(tmp_path):
    d = tmp_path / "data"
    d.mkdir()
    return d


@pytest.fixture()
def studio(fake, data_dir):
    """A Studio wired to the fake Petiht, keys saved, signed in, fast polling."""
    from studio.service import Studio

    s = Studio(data_dir, poll_scale=0.0)
    s.account.save_settings(baseUrl=fake.base_url, apiKey=API_KEY, apiSecret=API_SECRET)
    s.account.sign_in(USERNAME, PASSWORD)
    yield s
    s.close()


@pytest.fixture()
def studio_signed_out(fake, data_dir):
    from studio.service import Studio

    s = Studio(data_dir, poll_scale=0.0)
    s.account.save_settings(baseUrl=fake.base_url, apiKey=API_KEY, apiSecret=API_SECRET)
    yield s
    s.close()
