"""R7.2: the command bar picks a tool from keywords in Kreyòl, French and English."""
import pytest

from studio.router import route


@pytest.mark.parametrize(
    "text,tool",
    [
        # English
        ("restore grandma's photo", "restore"),
        ("fix this old picture of my grandfather", "restore"),
        ("a 10 second video of my shop", "video"),
        ("animate my product photo", "video"),
        ("next episode of my telenovela", "telenovela"),
        ("add a character to the series", "telenovela"),
        ("studio portrait skill from a selfie", "skills"),
        ("save my shop logo and slogan", "brandkit"),
        # French
        ("restaurer la vieille photo de grand-mère", "restore"),
        ("réparer une photo abîmée", "restore"),
        ("une vidéo de 10 secondes pour ma boutique", "video"),
        ("un nouvel épisode de la série", "telenovela"),
        ("une affiche pour un anniversaire", "skills"),
        ("le logo et les couleurs de ma marque", "brandkit"),
        # Kreyòl
        ("repare vye foto granmè m", "restore"),
        ("ranje ansyen foto fanmi an", "restore"),
        ("fè yon videyo 10 segonn pou boutik mwen", "video"),
        ("nouvo epizòd telenovela a", "telenovela"),
        ("ajoute yon pèsonaj nan seri a", "telenovela"),
        ("mete logo ak slogan mak mwen", "brandkit"),
    ],
)
def test_routes(text, tool):
    assert route(text)["tool"] == tool, route(text)


def test_duration_hint_in_three_languages():
    assert route("a 10 second video of my shop")["hints"]["duration"] == 10
    assert route("une vidéo de 5 secondes")["hints"]["duration"] == 5
    assert route("videyo 15 segonn")["hints"]["duration"] == 15
    assert route("8s clip")["hints"]["duration"] == 8


def test_other_hints():
    h = route("a square 720p video")["hints"]
    assert h == {"aspect": "1:1", "resolution": "720p"}
    assert route("vidéo verticale pour TikTok")["hints"]["aspect"] == "9:16"


def test_nothing_matches():
    r = route("bonjou tout moun")
    assert r["tool"] is None
    assert route("")["tool"] is None


def test_accents_and_case_do_not_matter():
    assert route("VIDÉO")["tool"] == route("video")["tool"] == "video"
    assert route("Épisode")["tool"] == "telenovela"


@pytest.mark.parametrize(
    "text",
    [
        "Plan my shop's week: 3 photos and 2 short videos for Boutik Lakay",
        "Planifie ma semaine : trois photos et deux vidéos",
        "Fè plan semèn mwen: 4 foto ak 1 videyo",
    ],
)
def test_week_plans_go_to_the_content_crew(text):
    assert route(text)["tool"] == "plan", route(text)


@pytest.mark.parametrize(
    "text,days,time",
    [
        ("Every Monday at 8:00, make a promo video from my Brand kit", ["mon"], "08:00"),
        ("Chaque vendredi à 18h, une photo promo pour la boutique", ["fri"], "18:00"),
        ("Chak lendi a 8è, fè yon videyo pou boutik la", ["mon"], "08:00"),
        ("every day at 7pm a photo of today's special", ["mon", "tue", "wed", "thu", "fri", "sat", "sun"], "19:00"),
    ],
)
def test_repeating_requests_go_to_schedules_with_day_and_time(text, days, time):
    r = route(text)
    assert r["tool"] == "schedules" and r["hints"]["days"] == days and r["hints"]["time"] == time, r


def test_a_count_is_not_a_time():
    assert "time" not in route("schedule 3 photos and 2 videos")["hints"]
    assert route("a 10 second video of my shop")["tool"] == "video"


@pytest.mark.parametrize(
    "text",
    [
        "Restore my grandmother's folder of old photos",
        "Restaurer le dossier de photos de grand-mère",
        "Ranje tout vye foto nan dosye grann mwen",
        "Make albums of all my old photos",
    ],
)
def test_a_folder_of_old_photos_goes_to_the_family_archive(text):
    assert route(text)["tool"] == "archive", route(text)


def test_one_old_photo_still_goes_to_restore():
    assert route("Restore this old photo of grandma")["tool"] == "restore"
    assert route("a 10 second video of my shop")["tool"] == "video"


@pytest.mark.parametrize(
    "text",
    [
        "Plan the season of my telenovela Lakay Grann",
        "Planifier la saison de ma télénovela",
        "Fè plan sezon telenovela mwen an",
        "Open the writers' room for the next season",
    ],
)
def test_a_season_goes_to_the_writers_room(text):
    assert route(text)["tool"] == "room", route(text)


def test_one_episode_still_goes_to_telenovela():
    assert route("Write the next episode of my telenovela")["tool"] == "telenovela"
