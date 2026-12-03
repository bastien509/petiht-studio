"""R6, R8, R9, R10: jobs poll to done, download to data/creations/, never retry a paid call."""
import base64
import time

import pytest

from studio.jobs import video_prompt
from studio.petiht import PetihtError

JPEG = b"\xff\xd8\xff\xe0" + b"jpeg-body" * 20
PNG = b"\x89PNG\r\n\x1a\n" + b"png-body" * 20


def photo(studio, name="grann.jpg", data=JPEG):
    return studio.add_photo(name, base64.b64encode(data).decode())["photoId"]


def wait(studio, jid, timeout=10):
    end = time.time() + timeout
    while time.time() < end:
        j = studio.jobs.get(jid, resume=False)
        if not j["active"]:
            return j
        time.sleep(0.02)
    raise AssertionError(f"job still running: {studio.jobs.get(jid, resume=False)}")


def test_restore_polls_to_done_and_downloads(studio, fake, data_dir):
    pid = photo(studio)
    job = studio.jobs.start("restore", {"photoId": pid, "prompt": "brighten the colours", "aspect": "4:3"}, confirm_price=21)
    j = wait(studio, job["id"])
    assert j["state"] == "done", j
    gen = fake.calls("ai/quick-post/generate")
    assert len(gen) == 1
    assert gen[0].json == {"image_url": gen[0].json["image_url"], "prompt": "brighten the colours", "aspect_ratio": "4:3", "price_seen": 0.21}
    assert len(fake.calls("ai/goat/status")) == fake.polls_until_done + 1
    [cid] = j["creationIds"]
    item = studio.creations.get(cid)
    f = data_dir / "creations" / item["file"]
    assert f.is_file() and f.read_bytes().startswith(b"\x89PNG")
    assert fake.video_credits == 500 - 21
    assert fake.header_failures == []


def test_paid_call_refused_without_confirmation(studio, fake):
    pid = photo(studio)
    with pytest.raises(PetihtError) as e:
        studio.jobs.start("restore", {"photoId": pid})
    assert e.value.code == "CONFIRM_PRICE_REQUIRED" and e.value.extra["price"] == 21.0
    with pytest.raises(PetihtError) as e:
        studio.jobs.start("restore", {"photoId": pid}, confirm_price=5)
    assert e.value.code == "PRICE_CHANGED"
    assert fake.calls("ai/goat/upload") == [] and fake.calls("ai/quick-post/generate") == []
    assert studio.jobs.list() == []


def test_price_change_after_confirmation_stops_before_the_paid_call(studio, fake):
    pid = photo(studio)
    job = studio.jobs.start("video", {"photoId": pid, "prompt": "Bonjou", "duration": 5, "resolution": "360p"}, confirm_price=41)
    # The quote above read 41; Petiht's next config says 60.
    fake.omni["360p"][5] = 60.0
    j = wait(studio, job["id"])
    assert j["state"] == "failed" and j["error"]["code"] == "PRICE_CHANGED"
    assert fake.calls("ai/petiht-pro/generate") == []
    assert fake.video_credits == 500


def test_lost_answer_on_paid_call_is_unknown_and_never_retried(studio, fake):
    fake.drop_answer_on.add("ai/petiht-pro/generate")
    job = studio.jobs.start("video", {"prompt": "Yon ti fi ap danse", "duration": 5, "resolution": "360p"}, confirm_price=41)
    j = wait(studio, job["id"])
    assert j["state"] == "unknown" and "Check your Petiht gallery" in j["error"]["message"]
    assert len(fake.calls("ai/petiht-pro/generate")) == 1
    # Asking again (page poll, MCP status) does not send it again either.
    studio.jobs.get(job["id"])
    time.sleep(0.1)
    assert len(fake.calls("ai/petiht-pro/generate")) == 1


def test_video_kreyol_fields_mirror_the_flutter_screen(studio, fake):
    pid = photo(studio, "shop.png", PNG)
    job = studio.jobs.start("video", {"photoId": pid, "prompt": "My shop in Pétion-Ville", "duration": 10,
                                       "resolution": "720p", "aspect": "16:9"}, confirm_price=124)
    j = wait(studio, job["id"])
    assert j["state"] == "done", j
    body = fake.calls("ai/petiht-pro/generate")[0].json
    assert body["feature"] == "kreyol" and body["duration"] == 10 and body["resolution"] == "720p"
    assert body["aspect_ratio"] == "16:9" and body["image_url"].startswith(fake.uploads_base + "/petiht_pro/")
    assert body["prompt"] == video_prompt("My shop in Pétion-Ville", 10)
    assert body["prompt"].startswith("[0-10s] My shop")
    item = studio.creations.get(j["creationIds"][0])
    assert item["kind"] == "video" and item["file"].endswith(".mp4")


def test_not_enough_credits_is_plain(studio, fake):
    fake.video_credits = 10
    job = studio.jobs.start("video", {"prompt": "x", "duration": 15, "resolution": "1080p"}, confirm_price=263)
    j = wait(studio, job["id"])
    assert j["state"] == "failed" and j["error"]["code"] == "NOT_ENOUGH_CREDITS"
    assert "Not enough video credits" in j["error"]["message"]


def test_batch_restore_keeps_going_when_one_fails(studio, fake):
    ids = [photo(studio, f"photo-{c}.jpg") for c in "abc"]
    fake.fail_generations = {2}  # Petiht fails the second photo
    job = studio.jobs.start("batch_restore", {"photoIds": ids, "prompt": ""}, confirm_price=21)
    assert job["price"]["count"] == 3
    j = wait(studio, job["id"])
    assert j["state"] == "partly-done", j
    b = j["batch"]
    assert (b["total"], b["done"], b["failed"]) == (3, 2, 1)
    assert [i["state"] for i in b["items"]] == ["done", "failed", "done"]
    assert b["items"][1]["error"]["code"] == "GENERATION_FAILED"
    assert len(j["creationIds"]) == 2
    assert len(fake.calls("ai/quick-post/generate")) == 3
    # 3 charges, 1 refund by Petiht for the failed one.
    assert fake.video_credits == 500 - 2 * 21
    assert [i["name"] for i in b["items"]] == ["photo-a.jpg", "photo-b.jpg", "photo-c.jpg"]


def test_batch_stops_spending_when_credits_run_out(studio, fake):
    ids = [photo(studio, f"p{i}.jpg") for i in range(3)]
    fake.video_credits = 30  # enough for one
    j = wait(studio, studio.jobs.start("batch_restore", {"photoIds": ids}, confirm_price=21)["id"])
    assert [i["state"] for i in j["batch"]["items"]] == ["done", "failed", "not-started"]
    assert len(fake.calls("ai/quick-post/generate")) == 2


def test_skill_run(studio, fake):
    pid = photo(studio)
    j = wait(studio, studio.jobs.start("skill", {"slug": "studio-portrait", "inputs": {"photo": pid, "backdrop": "blue"},
                                                 "title": "Studio portrait"}, confirm_price=15)["id"])
    assert j["state"] == "done", j
    run = fake.calls("ai/skills/run")[0].json
    assert run["slug"] == "studio-portrait" and run["client_request_id"] == j["id"]
    assert run["inputs"]["photo"].startswith("photos/2026/12/") and run["inputs"]["backdrop"] == "blue"
    assert fake.calls("ai/skills/run")[0].headers["x-app-build"] == "42"


def test_telenovela_episode(studio, fake):
    c = studio.client()
    sid = studio.tn("series-save", {"title": "Lakay Grann", "setting": "Jacmel"})["series"]["id"]
    pid = photo(studio)
    d = wait(studio, studio.jobs.start("tn_describe", {"seriesId": sid, "photoId": pid})["id"])
    assert d["state"] == "done" and "grey hair" in d["result"]["description"]
    studio.tn("character-save", {"seriesId": sid, "name": "Grann", "photoUrl": d["result"]["photoUrl"],
                                 "description": d["result"]["description"]})
    ep = studio.tn("episode-new", {"seriesId": sid})["episode"]
    w = wait(studio, studio.jobs.start("tn_write", {"episodeId": ep["id"], "idea": "@Grann opens her stall", "duration": 10})["id"])
    assert w["state"] == "done" and w["result"]["episode"]["scene"]
    j = wait(studio, studio.jobs.start("telenovela", {"episodeId": ep["id"], "duration": 10, "resolution": "720p", "aspect": "9:16"},
                                       confirm_price=124)["id"])
    assert j["state"] == "done", j
    item = studio.creations.get(j["creationIds"][0])
    assert item["kind"] == "episode" and item["title"].startswith("Episode 1")
    assert fake.calls("ai/telenovela/episode-generate")[0].json["duration"] == 10
    del c


def test_brand_kit_is_added_when_toggled(studio, fake):
    studio.save_brandkit({"name": "Boutik Lakay", "slogan": "Bèl kalite", "colors": ["#00209F", "#F5C518"], "style": "bright"})
    assert studio.brandkit.suffix() == 'Brand: Boutik Lakay. Slogan: "Bèl kalite". Brand colours: #00209F, #F5C518. Style: bright.'
    j = wait(studio, studio.jobs.start("video", {"prompt": "A shop video", "duration": 5, "resolution": "360p",
                                                 "useBrandKit": True}, confirm_price=41)["id"])
    assert "Brand: Boutik Lakay." in fake.calls("ai/petiht-pro/generate")[0].json["prompt"]
    j2 = wait(studio, studio.jobs.start("video", {"prompt": "No brand", "duration": 5, "resolution": "360p"}, confirm_price=41)["id"])
    assert "Brand:" not in fake.calls("ai/petiht-pro/generate")[1].json["prompt"]
    assert j["state"] == j2["state"] == "done"


def test_restore_word_limit_counts_the_brand_kit(studio):
    studio.save_brandkit({"name": "x", "slogan": " ".join(["mo"] * 40), "colors": []})  # 40 words, 119 chars
    pid = photo(studio)
    prompt = "please fix the scratches and the faded colours now"  # 9 words
    # 9 + 40 alone fit; with "Brand: x." and "Slogan:" the total is 52.
    studio.jobs.start("restore", {"photoId": pid, "prompt": prompt}, confirm_price=21)
    with pytest.raises(PetihtError) as e:
        studio.jobs.start("restore", {"photoId": pid, "prompt": prompt, "useBrandKit": True}, confirm_price=21)
    assert "50 words" in e.value.message


def test_bad_photo_refused(studio):
    with pytest.raises(PetihtError) as e:
        studio.add_photo("evil.svg", base64.b64encode(b"<svg onload=alert(1)>").decode())
    assert e.value.code == "BAD_IMAGE"


def test_resume_polls_but_never_resends(fake, data_dir):
    from studio.service import Studio
    from conftest import API_KEY, API_SECRET, USERNAME, PASSWORD

    s1 = Studio(data_dir, poll_scale=0.0, max_polls=1)
    s1.account.save_settings(baseUrl=fake.base_url, apiKey=API_KEY, apiSecret=API_SECRET)
    s1.account.sign_in(USERNAME, PASSWORD)
    fake.polls_until_done = 5
    j = wait(s1, s1.jobs.start("video", {"prompt": "x", "duration": 5, "resolution": "360p"}, confirm_price=41)["id"])
    assert j["state"] == "unknown" and j["error"]["code"] == "STILL_MAKING"
    s1.close()
    # Pretend the process stopped mid-poll.
    path = data_dir / "jobs" / f"{j['id']}.json"
    import json
    raw = json.loads(path.read_text(encoding="utf-8"))
    raw["state"] = "polling"
    path.write_text(json.dumps(raw), encoding="utf-8")
    s2 = Studio(data_dir, poll_scale=0.0)
    s2.jobs.resume_all()
    j2 = wait(s2, j["id"])
    assert j2["state"] == "done"
    assert len(fake.calls("ai/petiht-pro/generate")) == 1
    s2.close()
