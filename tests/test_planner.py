"""content-crew CC1: the planner without AI, in English, French and Kreyòl, with the Brand kit."""
import pytest

from studio.planner import build, parse

BRAND = {"name": "Boutik Lakay", "slogan": "Bèl kalite, bon pri.", "style": "bright and joyful", "colors": ["#00209F", "#F5C518"]}


@pytest.mark.parametrize(
    "text,photos,videos,shop",
    [
        ("Plan my shop's week: 3 photos and 2 short videos for Boutik Lakay", 3, 2, "Boutik Lakay"),
        ("Planifie ma semaine : trois photos et deux vidéos pour Boutik Lakay", 3, 2, "Boutik Lakay"),
        ("Fè plan semèn mwen: 4 foto ak 1 videyo pou Ti Machann Jacmel", 4, 1, "Ti Machann Jacmel"),
        ("two videos please", 0, 2, ""),
        ("plan my week", 3, 0, ""),
    ],
)
def test_parse_counts_and_shop(text, photos, videos, shop):
    p = parse(text)
    assert (p["photos"], p["videos"], p["shop"]) == (photos, videos, shop)


def test_short_videos_are_8_seconds_and_hints_win():
    assert parse("2 short videos")["duration"] == 8
    assert parse("2 videos of 15 seconds")["duration"] == 15
    assert parse("2 videos")["duration"] == 10


def test_plan_items_use_the_brand_kit_and_have_captions():
    plan = build("3 photos and 2 short videos", BRAND, lang="fr")
    items = plan["items"]
    assert [i["tool"] for i in items] == ["photo", "video", "photo", "video", "photo"]
    assert plan["title"] == "Boutik Lakay · week plan"
    for i in items:
        assert "Boutik Lakay" in i["prompt"] and "bright and joyful" in i["prompt"] and "#00209F" in i["prompt"]
        assert i["captionHt"].startswith("Boutik Lakay:") and "Bèl kalite, bon pri." in i["captionHt"]
        assert i["caption"] and "Boutik Lakay" in i["caption"]  # in French
    videos = [i for i in items if i["tool"] == "video"]
    assert all((v["duration"], v["aspect"], v["resolution"]) == (8, "9:16", "360p") for v in videos)
    photos = [i for i in items if i["tool"] == "photo"]
    assert all((p["aspect"], p["tier"]) == ("1:1", "standard") for p in photos)
    assert len({i["day"] for i in items}) == 5  # spread over the week


def test_kreyol_user_gets_one_caption():
    plan = build("2 foto", BRAND, lang="ht")
    assert all(i["caption"] == "" and i["captionHt"] for i in plan["items"])


def test_at_most_14_items():
    assert len(build("40 photos and 30 videos", {}, "en")["items"]) == 14


def test_no_brand_kit_no_shop_still_plans():
    plan = build("3 photos", {}, "en")
    assert plan["title"] == "Week plan" and len(plan["items"]) == 3
    assert all(not i["captionHt"].startswith(":") for i in plan["items"])
