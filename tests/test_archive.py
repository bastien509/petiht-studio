"""family-archive FA1-FA4: one total, background batch, resume without a second charge, retry, albums, memory video."""
import io
import time

import pytest
from studio.petiht import PetihtError
from test_jobs import JPEG, wait


class Crash(BaseException):
    """Stands for the process stopping: escapes the job's own error handling."""


def photos(studio, n=3):
    return [studio.store.save_photo(f"grann-{i}.jpg", JPEG)["photoId"] for i in range(n)]


def archive(studio, n=3, **over):
    ids = photos(studio, n)
    items = [{"photoId": p, "relPath": f"Fanmi/grann-{i}.jpg", "lastModified": 0} for i, p in enumerate(ids)]
    return studio.archives.create({"name": "Fanmi", "items": items, **over})["id"]


def settle(studio, aid, timeout=20):
    end = time.time() + timeout
    while time.time() < end:
        a = studio.archives.get(aid)
        if a["status"] not in ("running", "stopping"):
            return a
        time.sleep(0.03)
    raise AssertionError(studio.archives.get(aid))


def test_one_total_and_refusals(studio, fake):
    aid = archive(studio)
    q = studio.archives.quote(aid)
    assert q == {"count": 3, "unit": 21.0, "total": 63.0, "label": "3 × Petiht's price for one restoration"}
    with pytest.raises(PetihtError) as e:
        studio.archives.start(aid, None)
    assert e.value.code == "CONFIRM_TOTAL_REQUIRED" and e.value.extra["total"] == 63.0
    with pytest.raises(PetihtError) as e:
        studio.archives.start(aid, 60)
    assert e.value.code == "PRICE_CHANGED" and e.value.extra["total"] == 63.0
    assert fake.calls("ai/quick-post/generate") == [] and studio.jobs.list() == []
    with pytest.raises(PetihtError):
        studio.archives.create({"items": [{"photoId": "ph-0000000000000000"}] * 101})


def test_the_batch_keeps_going_when_one_photo_fails(studio, fake):
    aid = archive(studio)
    fake.fail_generations = {2}
    studio.archives.start(aid, 63)
    a = settle(studio, aid)
    assert a["status"] == "partly-done" and [i["state"] for i in a["items"]] == ["done", "failed", "done"]
    assert a["counts"] == {"waiting": 0, "working": 0, "done": 2, "failed": 1, "unknown": 0, "total": 3}
    assert len(fake.calls("ai/quick-post/generate")) == 3  # one paid call per photo
    assert all(studio.creations.get(i["creationId"])["kind"] == "photo" for i in a["items"] if i["state"] == "done")


def test_a_price_change_stops_before_the_next_photo(studio, fake):
    aid = archive(studio)
    real = studio.jobs.start

    def start_then_raise_price(*a, **k):
        out = real(*a, **k)
        fake.restore_cost_agc = 25.0
        return out

    studio.jobs.start = start_then_raise_price
    studio.archives.start(aid, 63)
    a = settle(studio, aid)
    assert a["status"] == "price-changed" and a["reason"]["code"] == "PRICE_CHANGED"
    assert len(fake.calls("ai/quick-post/generate")) <= 1  # nothing was sent at the new price
    left = [i for i in a["items"] if i["state"] != "done"]
    assert left and all(i["state"] == "waiting" for i in left)
    studio.jobs.start = real
    q = studio.archives.quote(aid)
    assert q["unit"] == 25.0 and q["total"] == 25.0 * len(left)
    studio.archives.start(aid, q["total"])
    assert settle(studio, aid)["status"] == "done"


def test_signed_out_stops_the_batch_and_charges_nothing_more(studio, fake):
    aid = archive(studio)
    real = studio.jobs.start

    def start_then_sign_out(*a, **k):
        out = real(*a, **k)
        studio.store.update_credentials(token=None)
        return out

    studio.jobs.start = start_then_sign_out
    studio.archives.start(aid, 63)
    a = settle(studio, aid)
    assert a["status"] == "stopped" and a["reason"]["code"] == "NOT_SIGNED_IN"
    assert all(i["state"] in ("waiting", "done") for i in a["items"])
    assert len(fake.calls("ai/quick-post/generate")) <= 1


def test_the_user_can_stop_and_continue(studio, fake):
    aid = archive(studio)
    real = studio.jobs.get
    pressed = []

    def get_and_press_stop(*a, **k):
        # The user presses Stop while the first photo is being made (no lock held then, as for a page request).
        if not pressed:
            pressed.append(studio.archives.stop(aid)["status"])
        return real(*a, **k)

    studio.jobs.get = get_and_press_stop
    studio.archives.start(aid, 63)
    a = settle(studio, aid)
    assert pressed == ["stopping"]
    assert a["status"] == "stopped" and [i["state"] for i in a["items"]] == ["done", "waiting", "waiting"]
    studio.jobs.get = real
    assert studio.archives.quote(aid)["total"] == 42.0
    studio.archives.start(aid, 42)
    assert settle(studio, aid)["status"] == "done"
    assert len(fake.calls("ai/quick-post/generate")) == 3


@pytest.mark.filterwarnings("ignore::pytest.PytestUnhandledThreadExceptionWarning")
def test_a_restart_after_the_paid_answer_polls_and_never_pays_twice(fake, data_dir):
    from conftest import API_KEY, API_SECRET, PASSWORD, USERNAME
    from studio.service import Studio

    a1 = Studio(data_dir, poll_scale=0.0)
    a1.account.save_settings(baseUrl=fake.base_url, apiKey=API_KEY, apiSecret=API_SECRET)
    a1.account.sign_in(USERNAME, PASSWORD)
    aid = archive(a1)

    def crash(*a, **k):
        raise Crash()

    a1.jobs._poll = crash  # the process "stops" right after Petiht answered the paid call
    a1.archives._wait_job = crash
    a1.archives.start(aid, 63)
    end = time.time() + 10
    while time.time() < end and not fake.calls("ai/quick-post/generate"):
        time.sleep(0.02)
    time.sleep(0.3)
    a1.close()
    assert len(fake.calls("ai/quick-post/generate")) == 1
    a2 = Studio(data_dir, poll_scale=0.0)  # the restart
    try:
        a2.jobs.resume_all()
        a2.archives.resume_all()
        a = settle(a2, aid)
        assert a["status"] == "done", a
        assert len(fake.calls("ai/quick-post/generate")) == 3  # the first photo was polled, not sent again
    finally:
        a2.close()


@pytest.mark.filterwarnings("ignore::pytest.PytestUnhandledThreadExceptionWarning")
def test_a_restart_before_the_paid_call_sends_it_once(fake, data_dir):
    from conftest import API_KEY, API_SECRET, PASSWORD, USERNAME
    from studio.service import Studio

    a1 = Studio(data_dir, poll_scale=0.0)
    a1.account.save_settings(baseUrl=fake.base_url, apiKey=API_KEY, apiSecret=API_SECRET)
    a1.account.sign_in(USERNAME, PASSWORD)
    aid = archive(a1)
    a1.jobs._submit = lambda job: None  # the job is saved, then the process stops before it runs

    def crash(*a, **k):
        raise Crash()

    a1.archives._wait_job = crash
    a1.archives.start(aid, 63)
    time.sleep(0.3)
    a1.close()
    assert fake.calls("ai/quick-post/generate") == []
    a2 = Studio(data_dir, poll_scale=0.0)
    try:
        a2.jobs.resume_all()
        a2.archives.resume_all()
        a = settle(a2, aid)
        assert a["status"] == "done" and len(fake.calls("ai/quick-post/generate")) == 3
    finally:
        a2.close()


def test_a_lost_answer_is_never_sent_again_nor_retried(studio, fake):
    aid = archive(studio, 2)
    fake.drop_answer_on = {"ai/quick-post/generate"}
    studio.archives.start(aid, 42)
    a = settle(studio, aid)
    assert [i["state"] for i in a["items"]] == ["unknown", "unknown"] and a["status"] == "partly-done"
    assert len(fake.calls("ai/quick-post/generate")) == 2
    assert studio.archives.retry_quote(aid)["count"] == 0  # "check your Petiht gallery" is not retried


def test_retry_failed_asks_for_their_own_total(studio, fake):
    aid = archive(studio)
    fake.fail_generations = {1}
    studio.archives.start(aid, 63)
    assert settle(studio, aid)["status"] == "partly-done"
    q = studio.archives.retry_quote(aid)
    assert q["count"] == 1 and q["total"] == 21.0
    with pytest.raises(PetihtError) as e:
        studio.archives.retry(aid, None)
    assert e.value.code == "CONFIRM_TOTAL_REQUIRED"
    studio.archives.retry(aid, 21)
    a = settle(studio, aid)
    assert a["status"] == "done" and len(fake.calls("ai/quick-post/generate")) == 4


def test_albums_by_folder_and_by_year(studio):
    from PIL import Image

    buf = io.BytesIO()
    im = Image.new("RGB", (8, 8), (200, 180, 150))
    exif = Image.Exif()
    exif.get_ifd(0x8769)[36867] = "1962:07:14 10:00:00"
    im.save(buf, "JPEG", exif=exif)
    old = studio.store.save_photo("lakay.jpg", buf.getvalue())["photoId"]
    p = photos(studio, 3)
    y1999, y2004 = 917_000_000_000, 1_080_000_000_000
    items = [{"photoId": p[0], "relPath": "Fanmi/1985/a.jpg", "lastModified": y1999},
             {"photoId": p[1], "relPath": "Fanmi/1985/b.jpg", "lastModified": y2004},
             {"photoId": p[2], "relPath": "Fanmi/c.jpg", "lastModified": y2004},
             {"photoId": old, "relPath": "Fanmi/Jakmel/lakay.jpg", "lastModified": y2004}]
    a = studio.archives.create({"name": "Fanmi", "items": items})
    assert a["albums"] == [{"name": "1985", "items": [0, 1]}, {"name": "Fanmi", "items": [2]}, {"name": "Jakmel", "items": [3]}]
    b = studio.archives.group(a["id"], "date")
    assert b["albums"] == [{"name": "1962", "items": [3]}, {"name": "1999", "items": [0]}, {"name": "2004", "items": [1, 2]}]
    assert studio.archives.before_path(a["id"], 3).read_bytes() == buf.getvalue()
    gif = studio.store.save_photo("x.gif", b"GIF89a" + b"\x00" * 20)["photoId"]
    with pytest.raises(PetihtError) as e:
        studio.archives.create({"items": [{"photoId": gif}]})
    assert e.value.code == "BAD_IMAGE"


def test_family_memory_video_uses_reference_with_its_own_price(studio, fake):
    aid = archive(studio)
    studio.archives.start(aid, 63)
    a = settle(studio, aid)
    with pytest.raises(PetihtError) as e:
        studio.archives.memory_quote(aid, {"items": [0, 1, 2, 0, 1, 2]})
    assert e.value.code == "BAD_REQUEST"
    assert studio.archives.memory_quote(aid, {"items": [0, 1, 2]})["credits"] == 57.0  # 10 s 360p, ai/telenovela/config
    with pytest.raises(PetihtError) as e:
        studio.archives.memory(aid, {"items": [0, 1, 2]}, None)
    assert e.value.code == "CONFIRM_PRICE_REQUIRED" and fake.calls("ai/petiht-pro/generate") == []
    job = studio.archives.memory(aid, {"items": [0, 1, 2]}, 57)["job"]
    done = wait(studio, job["id"])
    assert done["state"] == "done", done
    [call] = fake.calls("ai/petiht-pro/generate")
    body = call.json
    urls = [studio.creations.get(i["creationId"])["remoteUrl"] for i in a["items"]]
    assert body["feature"] == "reference" and body["image_url"] == urls[0] and body["ref_urls"] == urls[1:]
    assert set(body) == {"feature", "prompt", "image_url", "ref_urls", "duration", "aspect_ratio", "resolution"}
    assert studio.creations.get(done["creationIds"][0])["kind"] == "video"
