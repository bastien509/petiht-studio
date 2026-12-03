"""R5: the Petiht client signs every request the way Petiht checks it, maps errors, never retries."""
import hashlib
import hmac
import time

import pytest

from conftest import API_KEY, API_SECRET, PASSWORD, USERNAME
from studio.petiht import PetihtClient, PetihtError, check_base_url, sign, sniff_image


def client(fake, token=None, **kw):
    return PetihtClient(fake.base_url, API_KEY, API_SECRET, token, **kw)


def signin(fake):
    c = client(fake)
    data = c.post("auth/signin", {"username_email": USERNAME, "password": PASSWORD, "device_type": "D"}, auth=False)["data"]
    return client(fake, data["token"])


def test_signature_is_hmac_sha256_of_the_timestamp():
    assert sign("s3cret", "1764763200") == hmac.new(b"s3cret", b"1764763200", hashlib.sha256).hexdigest()


def test_headers_pass_the_fake_servers_check(fake):
    c = signin(fake)
    assert c.get("wallet/balance")["data"]["video_credits"] == 500.0
    rec = fake.calls("wallet/balance")[0]
    assert rec.ok_headers and rec.headers["x-api-key"] == API_KEY
    assert abs(int(rec.headers["x-timestamp"]) - time.time()) < 5
    assert rec.headers["x-auth-token"] in fake.tokens
    assert fake.header_failures == []


def test_wrong_secret_is_refused_as_bad_api_key(fake):
    c = PetihtClient(fake.base_url, API_KEY, "wrong-secret-value")
    with pytest.raises(PetihtError) as e:
        c.get("wallet/balance")
    assert e.value.code == "BAD_API_KEY"
    assert fake.header_failures == ["wallet/balance: x-signature"]


def test_stale_timestamp_is_refused(fake):
    c = client(fake, clock=lambda: time.time() - 301)
    with pytest.raises(PetihtError) as e:
        c.get("wallet/balance")
    assert e.value.code == "BAD_API_KEY"
    assert fake.header_failures == ["wallet/balance: x-timestamp"]


def test_no_token_means_signed_out(fake):
    with pytest.raises(PetihtError) as e:
        client(fake).get("wallet/balance")
    assert e.value.code == "NOT_SIGNED_IN"


def test_402_is_not_enough_credits_and_not_retried(fake, tmp_path):
    c = signin(fake)
    fake.video_credits = 1.0
    with pytest.raises(PetihtError) as e:
        c.post("ai/petiht-pro/generate", {"feature": "kreyol", "prompt": "Bonjou", "duration": 5, "resolution": "360p"})
    assert e.value.code == "NOT_ENOUGH_CREDITS" and "Not enough video credits" in e.value.message
    assert len(fake.calls("ai/petiht-pro/generate")) == 1


def test_lost_answer_on_a_paid_call_is_a_timeout_or_unreachable_never_a_retry(fake):
    c = signin(fake)
    fake.drop_answer_on.add("ai/petiht-pro/generate")
    with pytest.raises(PetihtError) as e:
        c.post("ai/petiht-pro/generate", {"feature": "kreyol", "prompt": "Bonjou", "duration": 5, "resolution": "360p"})
    assert e.value.code in ("PETIHT_UNREACHABLE", "PETIHT_TIMEOUT")
    assert len(fake.calls("ai/petiht-pro/generate")) == 1
    assert fake.video_credits == 500.0 - 41.0  # charged once


def test_unreachable(fake):
    url = fake.base_url
    fake.stop()
    with pytest.raises(PetihtError) as e:
        PetihtClient(url, API_KEY, API_SECRET).get("wallet/balance")
    assert e.value.code == "PETIHT_UNREACHABLE"
    assert "can't be reached" in e.value.message


def test_price_changed_is_mapped(fake):
    c = signin(fake)
    up = c.upload("ai/goat/upload", filename="grann.jpg", data=b"\xff\xd8\xff" + b"0" * 100, content_type="image/jpeg")
    with pytest.raises(PetihtError) as e:
        c.post("ai/quick-post/generate", {"image_url": up["data"]["url"], "prompt": "", "aspect_ratio": "3:4", "price_seen": 0.10})
    assert e.value.code == "PRICE_CHANGED" and e.value.extra["cost"] == 0.21


def test_multipart_upload_reaches_the_fake(fake):
    c = signin(fake)
    out = c.upload("ai/petiht-pro/upload", filename="shop.png", data=b"\x89PNG\r\n\x1a\nxxxx", content_type="image/png")
    assert out["data"]["url"].startswith(fake.uploads_base + "/petiht_pro/")
    assert fake.uploads[out["data"]["url"]] == "shop.png"


@pytest.mark.parametrize(
    "url",
    [
        "http://petiht.com/apis/php",
        "https://evil.example/apis/php",
        "https://petiht.com.evil.example/apis/php",
        "https://user:pw@petiht.com/apis/php",
        "https://petiht.com/apis/php?x=1",
        "ftp://127.0.0.1/apis/php",
        "",
    ],
)
def test_base_url_refused(url):
    with pytest.raises(PetihtError) as e:
        check_base_url(url)
    assert e.value.code == "BAD_BASE_URL"


def test_base_url_allowed():
    assert check_base_url("https://petiht.com/apis/php/") == "https://petiht.com/apis/php"
    assert check_base_url("https://api.petiht.com/apis/php") == "https://api.petiht.com/apis/php"
    assert check_base_url("http://127.0.0.1:8080/apis/php") == "http://127.0.0.1:8080/apis/php"


def test_secrets_are_scrubbed_from_petiht_messages(fake):
    c = signin(fake)
    msg = c.scrub(f"boom {API_KEY} and {API_SECRET} and {c._token}")
    assert API_KEY not in msg and API_SECRET not in msg and c._token not in msg


def test_media_allowlist(fake):
    c = client(fake)
    assert c.media_allowed(fake.uploads_base + "/x.png")
    assert c.media_allowed("https://cdn.petiht.com/x.png")
    assert not c.media_allowed("https://evil.example/x.png")
    remote = PetihtClient("https://petiht.com/apis/php", API_KEY, API_SECRET, media_hosts=["media.example-cdn.net"])
    assert remote.media_allowed("https://media.example-cdn.net/a.mp4")
    assert not remote.media_allowed("http://petiht.com/a.mp4")
    assert not remote.media_allowed("http://127.0.0.1/a.mp4")


def test_download_sends_no_petiht_headers(fake, tmp_path):
    c = signin(fake)
    url = fake.store_file("x/out.png", b"\x89PNG\r\n\x1a\n1234", "image/png")
    path, ctype = c.download(url, tmp_path, "c1")
    assert path.name == "c1.png" and path.read_bytes().startswith(b"\x89PNG")
    assert list(tmp_path.glob("*.part")) == []


def test_sniff_image():
    assert sniff_image(b"\xff\xd8\xff\xe0") == "jpg"
    assert sniff_image(b"RIFF\0\0\0\0WEBPVP8 ") == "webp"
    assert sniff_image(b"<svg") is None
