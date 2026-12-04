"""content-crew CC2, CC3: plans, one confirmed total, drafts, posting only after the user saw it."""
import pytest

from studio.petiht import PetihtError
from test_jobs import wait

BRAND = {"name": "Boutik Lakay", "slogan": "Bèl kalite.", "colors": ["#00209F"], "style": "bright"}


def plan_of(studio, text="3 photos and 2 short videos for Boutik Lakay"):
    studio.save_brandkit(BRAND)
    return studio.plans.create(request=text)


def wait_plan(studio, pid, timeout=15):
    import time

    end = time.time() + timeout
    while time.time() < end:
        p = studio.plans.get(pid)
        if all(i["status"] in ("done", "failed") for i in p["items"]):
            return p
        time.sleep(0.05)
    raise AssertionError(studio.plans.get(pid))


def test_quote_is_the_sum_of_petihts_prices(studio, fake):
    p = plan_of(studio)
    q = studio.plans.quote(p["id"])
    # 3 photos at the fake's 8 credits (ai/goat/config) + 2 videos 8 s 360p at 55 (ai/telenovela/config).
    assert [r["credits"] for r in q["items"]] == [8.0, 55.0, 8.0, 55.0, 8.0]
    assert q["total"] == 3 * 8 + 2 * 55 and q["count"] == 5
    assert q["label"] == "Sum of Petiht's prices for 5 items"
    # One config call per kind of price, nothing paid.
    assert len(fake.calls("ai/goat/config")) == 1 and len(fake.calls("ai/telenovela/config")) == 1
    assert fake.calls("ai/goat/generate-image") == [] and fake.calls("ai/petiht-pro/generate") == []


def test_make_all_needs_the_exact_total(studio, fake):
    p = plan_of(studio)
    with pytest.raises(PetihtError) as e:
        studio.plans.make(p["id"], None)
    assert e.value.code == "CONFIRM_TOTAL_REQUIRED" and e.value.extra["total"] == 134.0
    with pytest.raises(PetihtError) as e:
        studio.plans.make(p["id"], 100)
    assert e.value.code == "PRICE_CHANGED" and e.value.extra["total"] == 134.0
    assert fake.calls("ai/goat/generate-image") == [] and fake.calls("ai/petiht-pro/generate") == []
    assert studio.jobs.list() == []


def test_price_change_between_quote_and_make_starts_nothing(studio, fake):
    p = plan_of(studio, "2 photos")
    total = studio.plans.quote(p["id"])["total"]
    fake.image_cost_agc = 9.0
    with pytest.raises(PetihtError) as e:
        studio.plans.make(p["id"], total)
    assert e.value.code == "PRICE_CHANGED" and e.value.extra["total"] == 18.0
    assert studio.jobs.list() == []


def test_make_all_makes_every_item_and_drafts_them(studio, fake):
    p = plan_of(studio)
    total = studio.plans.quote(p["id"])["total"]
    made = studio.plans.make(p["id"], total)
    assert made["status"] == "making" and made["confirmedTotal"] == 134.0
    done = wait_plan(studio, p["id"])
    assert all(i["status"] == "done" and i["draftId"] for i in done["items"]), done["items"]
    assert len(fake.calls("ai/goat/generate-image")) == 3 and len(fake.calls("ai/petiht-pro/generate")) == 2
    assert fake.video_credits == 500 - 134
    body = fake.calls("ai/goat/generate-image")[0].json
    assert set(body) == {"prompt", "tier", "aspect_ratio", "resolution"} and body["resolution"] == "2k"
    assert "Boutik Lakay" in body["prompt"]
    drafts = studio.drafts.list()
    assert len(drafts) == 5 and all(d["status"] == "draft" and not d["previewed"] and d["postable"] for d in drafts)
    cap = next(d for d in drafts if d["kind"] == "photo")["caption"]
    assert cap.startswith("Boutik Lakay:") and "\n\n" in cap  # Kreyòl, then English
    assert fake.posts == []  # nothing posted by itself


def test_a_failed_item_does_not_stop_the_others(studio, fake):
    p = plan_of(studio, "3 photos")
    fake.fail_generations = {2}
    studio.plans.make(p["id"], studio.plans.quote(p["id"])["total"])
    done = wait_plan(studio, p["id"])
    # The fake fails the 2nd generation it receives; with 2 workers that can be item 1 or item 2.
    assert sorted(i["status"] for i in done["items"]) == ["done", "done", "failed"]
    assert done["status"] == "done" and len(studio.drafts.list()) == 2


def test_edit_and_remove_items(studio):
    p = plan_of(studio, "2 photos and 1 video")
    p = studio.plans.update_item(p["id"], 0, {"prompt": "A red dress on a hanger", "day": "fri", "captionHt": "Nouvo!"})
    assert p["items"][0]["prompt"] == "A red dress on a hanger" and p["items"][0]["day"] == "fri"
    with pytest.raises(PetihtError):
        studio.plans.update_item(p["id"], 1, {"duration": 7})
    p = studio.plans.remove_item(p["id"], 1)
    assert [i["n"] for i in p["items"]] == [0, 2]
    assert studio.plans.quote(p["id"])["count"] == 2


def test_agent_items_are_validated(studio):
    p = studio.plans.create(items=[{"tool": "photo", "prompt": "Shop front", "captionHt": "Bonjou", "day": "tue"},
                                   {"tool": "video", "prompt": "Walk", "duration": 15, "resolution": "720p"}], title="Agent plan", source="mcp")
    assert p["title"] == "Agent plan" and p["items"][1]["duration"] == 15
    for bad in ([{"tool": "music", "prompt": "x"}], [{"tool": "photo", "prompt": ""}], [], [{"tool": "photo", "prompt": "x"}] * 15):
        with pytest.raises(PetihtError):
            studio.plans.create(items=bad)


def made_draft(studio, text="1 photo"):
    p = plan_of(studio, text)
    studio.plans.make(p["id"], studio.plans.quote(p["id"])["total"])
    done = wait_plan(studio, p["id"])
    return studio.drafts.get(done["items"][0]["draftId"])


def test_post_needs_the_preview_and_the_press(studio, fake):
    d = made_draft(studio)
    with pytest.raises(PetihtError) as e:
        studio.drafts.post(d["id"], confirm=True, via="page")
    assert e.value.code == "NOT_PREVIEWED"
    studio.drafts.preview(d["id"])
    with pytest.raises(PetihtError) as e:
        studio.drafts.post(d["id"], confirm=None, via="page")
    assert e.value.code == "CONFIRM_POST_REQUIRED"
    assert fake.posts == []
    out = studio.drafts.post(d["id"], confirm=True, via="page")
    assert out["status"] == "posted" and out["postUrl"] == f"{fake.origin}/posts/{out['postId']}"
    [post] = fake.posts
    # Exactly the fields the Flutter app sends.
    assert set(post["body"]) == {"type", "url", "prompt"} and post["body"]["type"] == "image"
    assert post["body"]["prompt"] == d["caption"] and post["url"].startswith(fake.uploads_base)
    with pytest.raises(PetihtError) as e:
        studio.drafts.post(d["id"], confirm=True, via="page")
    assert e.value.code == "ALREADY_POSTED" and len(fake.posts) == 1


def test_editing_the_caption_needs_a_new_preview(studio, fake):
    d = made_draft(studio)
    studio.drafts.preview(d["id"])
    studio.drafts.edit(d["id"], "Nouvo koleksyon an rive!")
    with pytest.raises(PetihtError) as e:
        studio.drafts.post(d["id"], confirm=True, via="page")
    assert e.value.code == "NOT_PREVIEWED"
    studio.drafts.preview(d["id"])
    assert studio.drafts.post(d["id"], confirm=True, via="page")["status"] == "posted"
    assert fake.posts[0]["text"] == "🎨 Nouvo koleksyon an rive!"


def test_mcp_post_needs_the_exact_caption_when_not_previewed(studio, fake):
    d = made_draft(studio)
    with pytest.raises(PetihtError):
        studio.drafts.post(d["id"], confirm=True, via="mcp")
    with pytest.raises(PetihtError):
        studio.drafts.post(d["id"], confirm=True, via="mcp", caption_echo=d["caption"] + " ")
    assert fake.posts == []
    assert studio.drafts.post(d["id"], confirm=True, via="mcp", caption_echo=d["caption"])["status"] == "posted"


def test_lost_answer_is_check_never_posted_again(studio, fake):
    d = made_draft(studio)
    studio.drafts.preview(d["id"])
    fake.drop_answer_on.add("ai/post-to-feed")
    with pytest.raises(PetihtError):
        studio.drafts.post(d["id"], confirm=True, via="page")
    assert studio.drafts.get(d["id"])["status"] == "check"
    fake.drop_answer_on.clear()
    with pytest.raises(PetihtError) as e:
        studio.drafts.post(d["id"], confirm=True, via="page")
    assert e.value.code == "CHECK_PETIHT"
    assert len(fake.posts) == 1  # Petiht got it once


def test_refused_post_can_be_tried_again(studio, fake):
    d = made_draft(studio)
    studio.drafts.preview(d["id"])
    fake.can_publish = False
    with pytest.raises(PetihtError) as e:
        studio.drafts.post(d["id"], confirm=True, via="page")
    assert "permission to publish" in e.value.message
    assert studio.drafts.get(d["id"])["status"] == "failed"
    fake.can_publish = True
    assert studio.drafts.post(d["id"], confirm=True, via="page")["status"] == "posted"


def test_local_only_media_is_not_postable(studio, fake):
    import base64
    from test_jobs import JPEG

    cid = studio.creations.reserve_id()
    path = studio.store.creations_dir / f"{cid}.jpg"
    path.write_bytes(JPEG)
    studio.creations.add(kind="photo", tool="restore", title="x", prompt="", file=path, remote_url=None, cid=cid)
    d = studio.drafts.create(cid, "Bonjou", {"type": "manual"})
    studio.drafts.preview(d["id"])
    with pytest.raises(PetihtError) as e:
        studio.drafts.post(d["id"], confirm=True, via="page")
    assert e.value.code == "NOT_POSTABLE" and fake.posts == []
    del base64
