"""writers-room WR2-WR5: bible from a series, 10 outlines, continuity, free writing, one-total season, season page."""
import time

import pytest
from studio.petiht import PetihtError
from test_jobs import photo, wait


def series(studio, names=("Grann", "TiJan", "Manno")):
    sid = studio.tn("series-save", {"title": "Lakay Grann", "setting": "Yon lakou nan Jakmel"})["series"]["id"]
    for name in names:
        d = wait(studio, studio.jobs.start("tn_describe", {"seriesId": sid, "photoId": photo(studio)})["id"])
        studio.tn("character-save", {"seriesId": sid, "name": name, "photoUrl": d["result"]["photoUrl"],
                                     "description": f"{name}, from Jacmel", "voice": "warm", "personality": "proud"})
    return sid


def settle(studio, rid, timeout=30):
    end = time.time() + timeout
    while time.time() < end:
        r = studio.rooms.get(rid)
        busy = r["season"]["status"] == "running" or any(o["status"] in ("writing", "queued", "making") for o in r["outlines"])
        if not busy:
            return r
        time.sleep(0.03)
    raise AssertionError(studio.rooms.get(rid))


def room(studio, fake, **kw):
    fake.write_varies = True
    return studio.rooms.create(series(studio), **kw)


def test_bible_from_the_series_and_ten_outlines(studio, fake):
    r = room(studio, fake)
    b = r["bible"]
    assert r["title"] == "Lakay Grann" and b["setting"] == "Yon lakou nan Jakmel"
    assert [c["tag"] for c in b["characters"]] == ["@Grann", "@TiJan", "@Manno"]
    assert len(r["outlines"]) == 10 and [o["n"] for o in r["outlines"]] == list(range(1, 11))
    assert r["outlines"][0]["title"] == "The world and the people" and r["outlines"][9]["title"] == "The ending"
    assert all(1 <= len({t.lower() for t in __import__("re").findall(r"@\w+", o["idea"])}) <= 3 for o in r["outlines"])
    assert "Yon lakou nan Jakmel" in r["outlines"][0]["idea"]
    assert studio.rooms.check(r["id"])["issues"] == []  # every character appears, nothing over the limits
    # Planning is free: no paid call, no write call.
    assert fake.calls("ai/telenovela/episode-write") == [] and fake.calls("ai/telenovela/episode-generate") == []


def test_outlines_follow_the_language_and_can_be_edited(studio, fake):
    studio.account.save_settings(language="ht")
    r = room(studio, fake)
    assert r["outlines"][4]["title"] == "Vire a"
    r = studio.rooms.update_outline(r["id"], 2, {"title": "Mango yo disparèt", "idea": "@Grann chèche mango li yo; @TiJan konnen kote yo ye."})
    assert r["outlines"][1]["title"] == "Mango yo disparèt"
    r = studio.rooms.save_bible(r["id"], {"logline": "Yon fanmi, yon lakou, yon sekrè.", "rules": ["@Grann pa janm kite Jakmel."],
                                          "characters": [*r["bible"]["characters"], {"name": "Lili", "tag": "@Lili"}]})
    assert r["bible"]["logline"] and len(r["bible"]["characters"]) == 4
    with pytest.raises(PetihtError):
        studio.rooms.save_bible(r["id"], {"characters": [{"name": ""}]})


def test_the_continuity_check_flags_every_kind_of_conflict(studio, fake):
    r = room(studio, fake)
    rid = r["id"]
    chars = r["bible"]["characters"]
    chars[1]["leavesAfter"] = 3  # @TiJan leaves after episode 3
    studio.rooms.save_bible(rid, {"characters": [*chars, {"name": "Lili", "tag": "@Lili"}]})  # in the bible, not in Petiht
    studio.rooms.save_outlines(rid, [
        {"n": 1, "title": "Same", "idea": "@Grann @TiJan @Manno @Lili @Grann ak tout moun", "scene": "@Bòs rive.",
         "lines": [{"tag": "@Manno", "line": " ".join(["mo"] * 30)}]},
        {"n": 2, "title": "Same", "idea": "San pèsonn."},
        {"n": 5, "idea": "@TiJan tounen."},
        {"n": 6, "idea": "@Grann ak @Unknown.", "lines": [{"tag": "@Manno", "line": "Bonjou"}]},
    ])
    issues = studio.rooms.check(rid)
    codes = {(i["code"], i.get("n"), i.get("tag")) for i in issues["issues"]}
    assert ("NOT_IN_PETIHT_CAST", None, "@Lili") in codes
    assert ("UNKNOWN_TAG", 1, "@bòs") in codes  # Kreyòl letters, as Petiht's @[\p{L}\p{N}]+
    assert ("UNKNOWN_TAG", 6, "@unknown") in codes
    assert any(c[0] == "TOO_MANY_CAST" and c[1] == 1 for c in codes)
    assert ("NO_TAG", 2, None) in codes
    assert ("SAME_TITLE", 2, None) in codes
    assert ("AFTER_LAST_EPISODE", 5, "@TiJan") in codes
    assert ("SPEAKER_NOT_IN_EPISODE", 6, "@Manno") in codes
    over = next(i for i in issues["issues"] if i["code"] == "OVER_WORD_BUDGET")
    assert over["n"] == 1 and over["words"] == 30 and over["max"] == issues["wordBudget"] < 30  # the 10 s budget from ai/telenovela/config
    studio.rooms.save_outlines(rid, [{"n": n, "idea": "@Grann sèlman."} for n in range(1, 11)])
    assert any(i["code"] == "NEVER_APPEARS" and i["tag"] == "@Manno" for i in studio.rooms.check(rid)["issues"])


def test_writing_uses_the_open_episode_and_costs_nothing(studio, fake):
    r = room(studio, fake)
    credits = fake.video_credits
    studio.rooms.write(r["id"])
    r = settle(studio, r["id"])
    assert all(o["status"] == "written" and o["scene"] and o["lines"] for o in r["outlines"]), [o["status"] for o in r["outlines"]]
    assert len(fake.calls("ai/telenovela/episode-write")) == 10
    # Petiht keeps one open episode: every write went to the same one.
    assert len({c.json["id"] for c in fake.calls("ai/telenovela/episode-write")}) == 1 and len(fake.episodes) == 1
    assert [c.json["idea"] for c in fake.calls("ai/telenovela/episode-write")] == [o["idea"] for o in r["outlines"]]
    assert fake.video_credits == credits and fake.calls("ai/telenovela/episode-generate") == []
    assert r["outlines"][0]["scene"].startswith("Jacmel.")
    # A new idea needs a new script.
    r = studio.rooms.update_outline(r["id"], 3, {"idea": "@Manno rive ak yon nouvèl."})
    assert r["outlines"][2]["status"] == "outline" and r["outlines"][2]["scene"] == ""


def test_a_failed_write_keeps_the_outline(studio, fake):
    r = room(studio, fake)
    studio.rooms.update_outline(r["id"], 1, {"idea": "@Grann ak @Nobody."})
    studio.rooms.write(r["id"], [1])
    r = settle(studio, r["id"])
    o = r["outlines"][0]
    assert o["status"] == "outline" and "not in your cast" in o["error"]["message"]


def written(studio, fake, n=3, **kw):
    r = room(studio, fake, **kw)
    studio.rooms.write(r["id"], list(range(1, n + 1)))
    return settle(studio, r["id"])


def test_the_season_has_one_total_and_one_yes(studio, fake):
    r = written(studio, fake)
    q = studio.rooms.quote_season(r["id"])
    assert q == {"count": 3, "unit": 124.0, "total": 372.0, "label": "3 × Petiht's price for one 10 s 720p episode"}
    with pytest.raises(PetihtError) as e:
        studio.rooms.make_season(r["id"], None)
    assert e.value.code == "CONFIRM_TOTAL_REQUIRED" and e.value.extra["total"] == 372.0
    with pytest.raises(PetihtError) as e:
        studio.rooms.make_season(r["id"], 300)
    assert e.value.code == "PRICE_CHANGED"
    assert fake.calls("ai/telenovela/episode-generate") == []
    credits = fake.video_credits
    studio.rooms.make_season(r["id"], 372)
    r = settle(studio, r["id"])
    assert r["season"]["status"] == "done" and [o["status"] for o in r["outlines"][:3]] == ["done"] * 3
    assert all(o["status"] == "outline" for o in r["outlines"][3:])  # not written, not made, not charged
    gens = fake.calls("ai/telenovela/episode-generate")
    assert len(gens) == 3 and fake.video_credits == credits - 372
    # Each episode went to its own Petiht episode, with the room's script.
    assert len({g.json["id"] for g in gens}) == 3
    assert [g.json["scene"] for g in gens] == [o["scene"] for o in r["outlines"][:3]]
    assert [studio.creations.get(o["creationId"])["kind"] for o in r["outlines"][:3]] == ["episode"] * 3


def test_a_failed_episode_does_not_stop_the_season(studio, fake):
    r = written(studio, fake)
    real = studio.jobs.start
    calls = []

    def start_and_fail_the_second(tool, spec, *a, **k):
        if tool == "telenovela":
            calls.append(1)
            if len(calls) == 2:
                # A fresh Petiht episode with no scene: Petiht answers 400 "Write the episode first" to the paid call.
                spec = {**spec, "scene": ""}
        return real(tool, spec, *a, **k)

    studio.jobs.start = start_and_fail_the_second
    studio.rooms.make_season(r["id"], 372)
    r = settle(studio, r["id"])
    studio.jobs.start = real
    assert [o["status"] for o in r["outlines"][:3]] == ["done", "failed", "done"] and r["season"]["status"] == "partly-done"


def test_a_price_change_stops_the_season_before_the_next_episode(studio, fake):
    r = written(studio, fake)
    real = studio.jobs.start

    def start_then_raise(tool, spec, *a, **k):
        out = real(tool, spec, *a, **k)
        if tool == "telenovela":
            fake.omni["720p"][10] = 130.0
        return out

    studio.jobs.start = start_then_raise
    studio.rooms.make_season(r["id"], 372)
    r = settle(studio, r["id"])
    studio.jobs.start = real
    assert r["season"]["status"] == "price-changed"
    assert len(fake.calls("ai/telenovela/episode-generate")) <= 1
    assert all(o["status"] in ("done", "written") for o in r["outlines"][:3])
    q = studio.rooms.quote_season(r["id"])
    assert q["unit"] == 130.0


class Crash(BaseException):
    pass


@pytest.mark.filterwarnings("ignore::pytest.PytestUnhandledThreadExceptionWarning")
def test_a_restart_goes_on_without_a_second_charge(fake, data_dir):
    from conftest import API_KEY, API_SECRET, PASSWORD, USERNAME
    from studio.service import Studio

    a = Studio(data_dir, poll_scale=0.0)
    a.account.save_settings(baseUrl=fake.base_url, apiKey=API_KEY, apiSecret=API_SECRET)
    a.account.sign_in(USERNAME, PASSWORD)
    r = written(a, fake)

    def crash(*x, **k):
        raise Crash()

    a.jobs._poll = crash  # stops right after Petiht answered the first paid call
    a.rooms._wait = crash
    a.rooms.make_season(r["id"], 372)
    end = time.time() + 10
    while time.time() < end and not fake.calls("ai/telenovela/episode-generate"):
        time.sleep(0.02)
    time.sleep(0.3)
    a.close()
    assert len(fake.calls("ai/telenovela/episode-generate")) == 1
    b = Studio(data_dir, poll_scale=0.0)
    try:
        b.jobs.resume_all()
        b.rooms.resume_all()
        done = settle(b, r["id"])
        assert done["season"]["status"] == "done", done["season"]
        assert len(fake.calls("ai/telenovela/episode-generate")) == 3
    finally:
        b.close()


def test_the_season_page_holds_only_the_picked_parts(studio, fake):
    from studio.gateway import Gateway

    r = written(studio, fake, n=2)
    with pytest.raises(PetihtError):
        studio.rooms.season_page(r["id"], {"parts": []}, Gateway({}))
    out = studio.rooms.season_page(r["id"], {"title": "Lakay Grann · Sezon 1", "parts": ["bible", "outlines"]}, Gateway({}))
    assert out["page"]["artifactError"]["code"] == "GATEWAY_UNAVAILABLE"
    page = studio.rooms.page_file(r["id"]).read_text(encoding="utf-8")
    assert "Lakay Grann · Sezon 1" in page and "@Grann" in page and r["outlines"][0]["idea"].split(".")[0] in page
    assert r["outlines"][0]["scene"] not in page  # scripts were not picked
    for leak in ("http://", "https://", "petiht.com", "/content/uploads", "manmanjo", r["id"]):
        assert leak not in page, leak
    studio.rooms.season_page(r["id"], {"parts": ["scripts"]}, Gateway({}))
    page = studio.rooms.page_file(r["id"]).read_text(encoding="utf-8")
    assert r["outlines"][0]["scene"].replace("'", "&#x27;") in page and "Bible" not in page


def test_a_lost_paid_answer_is_never_sent_again(studio, fake):
    r = written(studio, fake, n=2)
    fake.drop_answer_on = {"ai/telenovela/episode-generate"}
    studio.rooms.make_season(r["id"], 248)
    r = settle(studio, r["id"])
    assert [o["status"] for o in r["outlines"][:2]] == ["unknown", "unknown"] and r["season"]["status"] == "partly-done"
    assert len(fake.calls("ai/telenovela/episode-generate")) == 2  # one each, never again
    assert studio.rooms.quote_season(r["id"])["count"] == 0  # "check your Petiht gallery" is not offered again
