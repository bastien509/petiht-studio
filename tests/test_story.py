"""Story video (Story Studio, Pro) and Telenovela deletes, against the fake Petiht.
Added outside Kiro, with the Story video page."""
import pytest

from studio.petiht import PetihtError
from test_jobs import PNG, photo, wait


def _story(url, **kw):
    spec = {"imageUrl": url, "scene": "A street.", "environment": "Jacmel.",
            "characters": [{"description": "A woman in yellow", "silent": False, "speech": "Bonjou!"},
                           {"description": "A man in a hat", "silent": True}],
            "actions": "@Person1 waves at @Person2.", "duration": 8, "resolution": "720p", "aspect": "9:16"}
    spec.update(kw)
    return spec


def test_analyze_uploads_then_describes_the_photo(studio, fake):
    pid = photo(studio, "street.png", PNG)
    j = wait(studio, studio.jobs.start("story_analyze", {"photoId": pid})["id"])
    assert j["state"] == "done", j
    r = j["result"]
    assert r["imageUrl"].startswith(fake.uploads_base + "/petiht_pro/")
    assert r["people"] == ["A woman in a yellow dress (left)", "A man with a straw hat (right)"]
    assert r["scene"] and r["environment"]
    assert fake.calls("ai/story-studio/analyze")[0].json == {"image_url": r["imageUrl"]}


def test_story_fields_mirror_the_flutter_screen_and_price_is_the_video_price(studio, fake):
    pid = photo(studio, "street.png", PNG)
    url = wait(studio, studio.jobs.start("story_analyze", {"photoId": pid})["id"])["result"]["imageUrl"]
    price = studio.quote("video", {"duration": 8, "resolution": "720p"})["credits"]
    j = wait(studio, studio.jobs.start("story", _story(url), confirm_price=price)["id"])
    assert j["state"] == "done", j
    body = fake.calls("ai/story-studio/generate")[0].json
    assert body["image_url"] == url and body["duration"] == 8 and body["resolution"] == "720p" and body["aspect_ratio"] == "9:16"
    assert body["characters"] == [{"description": "A woman in yellow", "silent": False, "speech": "Bonjou!"},
                                  {"description": "A man in a hat", "silent": True, "speech": ""}]
    assert body["actions"] == "@Person1 waves at @Person2."
    assert studio.creations.get(j["creationIds"][0])["kind"] == "video"


def test_story_refuses_without_the_price_and_sends_nothing(studio, fake):
    with pytest.raises(PetihtError):
        studio.jobs.start("story", _story(fake.uploads_base + "/petiht_pro/x.png"))
    assert not fake.calls("ai/story-studio/generate")


@pytest.mark.parametrize("bad, msg", [
    ({"actions": "@Person3 dances."}, "@Person3"),
    ({"characters": [{"description": "", "silent": True}]}, "Describe Person 1"),
    ({"characters": [{"description": "A woman", "silent": False, "speech": ""}]}, "says"),
    ({"imageUrl": "https://example.com/x.png"}, "photo"),
])
def test_story_checks_the_cast_and_tags(studio, fake, bad, msg):
    with pytest.raises(PetihtError) as e:
        studio.jobs.start("story", _story(fake.uploads_base + "/petiht_pro/x.png", **bad), confirm_price=1)
    assert msg in e.value.message


def test_story_for_non_pro_says_so_plainly(studio, fake):
    fake.is_pro = False
    pid = photo(studio, "street.png", PNG)
    j = wait(studio, studio.jobs.start("story_analyze", {"photoId": pid})["id"])
    assert j["state"] == "failed" and j["error"]["code"] == "PRO_REQUIRED"
    assert "Pro" in j["error"]["message"]


def test_telenovela_deletes(studio, fake):
    s = studio.tn("series-save", {"title": "Lakay Grann", "setting": "Jacmel"})["series"]
    assert studio.tn("series-delete", {"id": s["id"]}) == {"deleted": True}
    assert fake.calls("ai/telenovela/series-delete")[0].json == {"id": s["id"]}
    assert studio.tn("character-delete", {"id": 7}) == {"deleted": True}


def test_media_by_url_only_serves_petiht_urls(studio, fake):
    pid = photo(studio, "grann.png", PNG)
    url = wait(studio, studio.jobs.start("story_analyze", {"photoId": pid})["id"])["result"]["imageUrl"]
    studio.media.wait = 5
    full = studio.media.by_url(url, "full")
    assert full.read_bytes() == PNG
    for bad in ("https://example.com/x.png", "file:///C:/Windows/win.ini", "", None, "https://petiht.com.evil.com/a.png"):
        with pytest.raises(PetihtError):
            studio.media.by_url(bad, "thumb")
