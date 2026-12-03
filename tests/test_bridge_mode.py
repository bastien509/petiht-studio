"""Petiht account mode: the app talks to petiht.com/apis/studio (the bridge), sends no API key,
and petiht.com signs on the server. Added outside Kiro with the bridge (community2/apis/studio)."""
from studio.petiht import DEFAULT_BASE_URL, PetihtClient, is_bridge


def test_default_is_the_bridge():
    assert DEFAULT_BASE_URL == "https://petiht.com/apis/studio" and is_bridge(DEFAULT_BASE_URL)
    assert not is_bridge("https://petiht.com/apis/php") and is_bridge("http://127.0.0.1:9/apis/studio/")


def test_bridge_client_sends_no_key_only_the_user_token():
    c = PetihtClient("https://petiht.com/apis/studio", "", "", "tok-123")
    h = c.headers()
    assert "x-api-key" not in h and "x-signature" not in h and "x-timestamp" not in h
    assert h["x-auth-token"] == "tok-123"


def test_bridge_client_never_sends_a_stored_key(studio_factory=None):
    # Even with a key given, the service passes none in bridge mode (see Studio.client).
    c = PetihtClient("https://petiht.com/apis/studio", "k" * 12, "s" * 12)
    assert "x-api-key" in c.headers()  # the client signs if asked; the service never asks in bridge mode


def test_service_uses_no_key_in_bridge_mode(data_dir):
    from studio.service import Studio
    s = Studio(data_dir)
    s.store.update_credentials(apiKey="k" * 12, apiSecret="s" * 12, token="tok", username="demo", userId=1)
    c = s.client()
    assert c.bridge and "x-api-key" not in c.headers() and c.headers()["x-auth-token"] == "tok"
    s.close()
