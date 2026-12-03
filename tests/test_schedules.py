"""scheduled-drops SD1-SD3: schedules, caps per run and per week, paused, failed, auto-post, notes."""
import threading
import time
from datetime import datetime, timedelta, timezone

import pytest
from studio.petiht import PetihtError
from studio.schedules import latest_slot, next_slot

ALL_DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]


def base(**over):
    s = {"name": "Monday promo", "tool": "photo", "prompt": "A bright promo photo for {brand} on {date}",
         "captionHt": "Vin wè {brand}!", "caption": "Come see {brand}!", "useBrandKit": False,
         "days": ALL_DAYS, "time": "08:00", "tz": "UTC", "aspect": "1:1", "tier": "standard",
         "capRun": 10, "capWeek": 30, "autoPost": False}
    s.update(over)
    return s


def due_soon(studio, minutes_ago=10, **over):
    """A schedule whose last slot was a few minutes ago, made two days ago (so the slot counts)."""
    t = (datetime.now(timezone.utc) - timedelta(minutes=minutes_ago)).strftime("%H:%M")
    s = studio.schedules.create(base(time=t, **over), 8.0 if over.get("tool", "photo") == "photo" else 57.0)
    path = studio.schedules._path(s["id"])
    raw = studio.store.read_json(path, None)
    raw["createdAt"] = (datetime.now(timezone.utc) - timedelta(days=2)).strftime("%Y-%m-%dT%H:%M:%SZ")
    studio.store.write_json(path, raw)
    return s["id"]


def wait_runs(studio, sid, timeout=15):
    end = time.time() + timeout
    while time.time() < end:
        s = studio.schedules.get(sid)
        if not any(r["state"] in ("making", "posting") for r in s["runs"]):
            return s
        time.sleep(0.05)
    raise AssertionError(studio.schedules.get(sid))


def test_create_needs_petihts_price_and_sane_caps(studio, fake):
    with pytest.raises(PetihtError) as e:
        studio.schedules.create(base(), None)
    assert e.value.code == "CONFIRM_PRICE_REQUIRED" and e.value.extra["price"] == 8.0
    with pytest.raises(PetihtError) as e:
        studio.schedules.create(base(), 7)
    assert e.value.code == "PRICE_CHANGED"
    with pytest.raises(PetihtError) as e:
        studio.schedules.create(base(capRun=5), 8)
    assert e.value.code == "CAP_TOO_LOW" and e.value.extra["which"] == "run"
    with pytest.raises(PetihtError) as e:
        studio.schedules.create(base(capWeek=9), 8)
    assert e.value.code == "CAP_TOO_LOW" and e.value.extra["which"] == "week"
    with pytest.raises(PetihtError) as e:
        studio.schedules.create(base(days=["someday"]), 8)
    assert e.value.code == "BAD_REQUEST"
    s = studio.schedules.create(base(), 8)
    assert s["id"].startswith("sc-") and s["confirmedPrice"] == 8.0 and s["capRun"] == 10 and not s["paused"]
    assert s["nextRun"] and s["spentWeek"] == 0 and s["spentLabel"] == "Sum of Petiht's prices of this week's runs"
    assert fake.calls("ai/goat/generate-image") == []  # saving a schedule spends nothing


def test_slots_are_in_the_users_time_zone(studio):
    s = {"days": ["mon"], "time": "08:00", "tz": "America/Port-au-Prince"}
    # Monday 7 December 2026, 12:00 UTC = 07:00 in Port-au-Prince (UTC-5): the next run is today 08:00 there.
    now = datetime(2026, 12, 7, 12, 0, tzinfo=timezone.utc)
    assert next_slot(s, now).isoformat() == "2026-12-07T08:00:00-05:00"
    assert latest_slot(s, now).isoformat() == "2026-11-30T08:00:00-05:00"
    later = datetime(2026, 12, 7, 13, 30, tzinfo=timezone.utc)  # 08:30 there
    assert latest_slot(s, later).isoformat() == "2026-12-07T08:00:00-05:00"
    assert next_slot(s, later).isoformat() == "2026-12-14T08:00:00-05:00"


def test_a_due_run_makes_a_draft_and_never_posts_when_auto_post_is_off(studio, fake):
    studio.save_brandkit({"name": "Boutik Lakay", "slogan": "", "colors": [], "style": ""})
    sid = due_soon(studio)
    out = studio.schedules.run_due(tick=True)
    assert [r["state"] for r in out["started"]] == ["making"]
    s = wait_runs(studio, sid)
    run = s["runs"][0]
    assert run["state"] == "drafted" and run["price"] == 8.0 and run["counted"] and run["draftId"]
    body = fake.calls("ai/goat/generate-image")[0].json
    assert "Boutik Lakay" in body["prompt"] and "{brand}" not in body["prompt"]
    d = studio.drafts.get(run["draftId"])
    assert d["status"] == "draft" and d["caption"].startswith("Vin wè Boutik Lakay!") and not d["previewed"]
    assert fake.posts == []  # SD2.7
    assert s["spentWeek"] == 8.0
    assert studio.schedules.list()["lastCheck"]
    # The same slot never runs twice.
    studio.schedules.run_due()
    assert len(fake.calls("ai/goat/generate-image")) == 1
    # One note; marked sent only when the cron says Kiro Crew took it.
    notes = studio.schedules.run_due(start=False)["notes"]
    assert [n["text"] for n in notes] == ["Monday promo: your photo is ready. Open Petiht Studio to preview it and post it."]
    assert notes[0]["title"] == "Petiht Studio"
    assert studio.schedules.notes_sent([notes[0]["runId"]]) == {"marked": 1}
    assert studio.schedules.run_due(start=False)["notes"] == []


def test_a_paused_schedule_does_nothing(studio, fake):
    sid = due_soon(studio)
    studio.schedules.update(sid, {"paused": True})
    before = len(fake.requests)
    out = studio.schedules.run_due()
    assert out["started"] == [] and out["notes"] == []
    assert len(fake.requests) == before  # not even a price read (SD2.3)
    s = studio.schedules.get(sid)
    assert s["runs"] == [] and s["nextRun"] is None and s["lastSlot"] is None
    studio.schedules.update(sid, {"paused": False})
    assert [r["state"] for r in studio.schedules.run_due()["started"]] == ["making"]


def test_the_cap_per_run_stops_a_run_and_spends_nothing(studio, fake):
    sid = due_soon(studio)
    fake.image_cost_agc = 12.0  # Petiht raised its price above the cap of 10
    credits = fake.video_credits
    out = studio.schedules.run_due()
    assert [r["state"] for r in out["started"]] == ["capped"]
    assert fake.calls("ai/goat/generate-image") == [] and fake.video_credits == credits
    s = studio.schedules.get(sid)
    assert s["spentWeek"] == 0 and not s["runs"][0]["counted"]
    assert out["notes"][0]["text"] == ("Monday promo: not made. Petiht's price is 12 credits, above your cap of 10 per run. "
                                       "Nothing was spent.")


def test_the_cap_per_week_stops_a_run(studio, fake):
    sid = due_soon(studio, capRun=8, capWeek=12)
    s = studio.schedules.run_now(sid, 8)  # Run now, confirmed: 8 of 12 this week
    wait_runs(studio, sid)
    out = studio.schedules.run_due()
    assert [r["state"] for r in out["started"]] == ["capped"]
    assert len(fake.calls("ai/goat/generate-image")) == 1
    note = next(n for n in out["notes"] if "This week" in n["text"])
    assert "already used 8 of your 12 credits a week, and this one costs 8" in note["text"]
    assert studio.schedules.get(sid)["spentWeek"] == 8.0 and s["runs"][0]["trigger"] == "now"


def test_a_failed_run_is_reported(studio, fake):
    sid = due_soon(studio)
    fake.fail_generations = {1}
    studio.schedules.run_due()
    s = wait_runs(studio, sid)
    assert s["runs"][0]["state"] == "failed" and s["runs"][0]["error"]["code"]
    note = studio.schedules.notes()[0]["text"]
    assert note.startswith("Monday promo: not made.") and len(note) > len("Monday promo: not made. ")
    assert fake.posts == [] and studio.drafts.list() == []
    assert len(fake.calls("ai/goat/generate-image")) == 1  # never retried


def test_a_run_that_cannot_reach_petiht_is_reported_and_retries_nothing(studio, fake):
    sid = due_soon(studio)
    studio.account.sign_out()
    out = studio.schedules.run_due()
    assert [r["state"] for r in out["started"]] == ["failed"]
    assert "Sign in" in out["notes"][0]["text"]
    assert studio.schedules.get(sid)["runs"][0]["error"]["code"] == "NOT_SIGNED_IN"


def test_auto_post_posts_once(studio, fake):
    sid = due_soon(studio, autoPost=True)
    studio.schedules.run_due()
    s = wait_runs(studio, sid)
    run = s["runs"][0]
    assert run["state"] == "posted" and run["postUrl"].endswith(f"/posts/{fake.posts[0]['post_id']}")
    assert len(fake.posts) == 1 and studio.drafts.get(run["draftId"])["via"] == "auto"
    assert "posted on Petiht (8 credits, Petiht's price)" in studio.schedules.notes()[0]["text"]
    studio.schedules.run_due()
    studio.list_drafts()
    assert len(fake.posts) == 1


def test_auto_post_lost_answer_is_never_posted_again(studio, fake):
    sid = due_soon(studio, autoPost=True)
    fake.drop_answer_on = {"ai/post-to-feed"}
    studio.schedules.run_due()
    s = wait_runs(studio, sid)
    assert s["runs"][0]["state"] == "post-failed"
    assert studio.drafts.get(s["runs"][0]["draftId"])["status"] == "check"
    studio.schedules.run_due()
    assert len(fake.calls("ai/post-to-feed")) == 1


def test_a_late_run_is_missed_not_made(studio, fake):
    sid = due_soon(studio, minutes_ago=4 * 60)
    out = studio.schedules.run_due()
    assert [r["state"] for r in out["started"]] == ["missed"]
    assert fake.calls("ai/goat/config") == [fake.calls("ai/goat/config")[0]]  # only the one read when it was saved
    assert "was missed" in out["notes"][0]["text"] and studio.schedules.get(sid)["spentWeek"] == 0


def test_run_now_needs_the_fresh_price_and_respects_the_caps(studio, fake):
    sid = due_soon(studio)
    with pytest.raises(PetihtError) as e:
        studio.schedules.run_now(sid, None)
    assert e.value.code == "CONFIRM_PRICE_REQUIRED"
    fake.image_cost_agc = 11.0
    with pytest.raises(PetihtError) as e:
        studio.schedules.run_now(sid, 8)
    assert e.value.code == "PRICE_CHANGED" and e.value.extra["price"] == 11.0
    with pytest.raises(PetihtError) as e:
        studio.schedules.run_now(sid, 11)
    assert e.value.code == "OVER_CAP" and e.value.extra["which"] == "run"
    assert fake.calls("ai/goat/generate-image") == [] and studio.schedules.get(sid)["runs"] == []


def test_raising_a_cap_needs_the_price_again(studio, fake):
    sid = due_soon(studio)
    with pytest.raises(PetihtError) as e:
        studio.schedules.update(sid, {"capWeek": 100})
    assert e.value.code == "CONFIRM_PRICE_REQUIRED"
    assert studio.schedules.update(sid, {"capWeek": 100}, 8)["capWeek"] == 100


def test_notes_follow_the_app_language(studio, fake):
    studio.account.save_settings(language="ht")
    due_soon(studio)
    fake.image_cost_agc = 12.0
    note = studio.schedules.run_due()["notes"][0]["text"]
    assert note == "Monday promo: li pa fèt. Pri Petiht la se 12 kredi, li depase limit ou a ki se 10 pa fwa. Ou pa depanse anyen."


def test_a_slot_runs_once_when_backend_and_mcp_look_at_the_same_time(studio, fake, data_dir):
    from studio.service import Studio
    sid = due_soon(studio)
    other = Studio(data_dir, owner="mcp", poll_scale=0.0)
    try:
        go = threading.Barrier(2)
        def tick(st):
            go.wait()
            st.schedules.run_due()
        ts = [threading.Thread(target=tick, args=(st,)) for st in (studio, other)]
        for t in ts:
            t.start()
        for t in ts:
            t.join()
        wait_runs(studio, sid)
        assert len(fake.calls("ai/goat/generate-image")) == 1
        assert len(studio.schedules.get(sid)["runs"]) == 1
    finally:
        other.close()


def test_delete(studio):
    sid = due_soon(studio)
    assert studio.schedules.delete(sid) == {"id": sid, "deleted": True}
    with pytest.raises(PetihtError):
        studio.schedules.get(sid)
    assert studio.schedules.list()["schedules"] == []
