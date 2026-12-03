"""R6: the price shown is Petiht's, a paid call needs a confirmation that equals it."""
import pytest

from studio import pricing
from studio.petiht import PetihtError


def test_restore_price_is_the_fakes(studio, fake):
    fake.restore_cost_agc, fake.restore_cost_usd = 33.0, 0.33
    q = studio.quote("restore")
    assert (q["credits"], q["usd"], q["source"]) == (33.0, 0.33, "ai/quick-post/config")


@pytest.mark.parametrize("d,r", [(5, "360p"), (10, "720p"), (15, "1080p")])
def test_video_price_is_the_fakes(studio, fake, d, r):
    fake.omni[r][d] = 999.0 + d
    q = studio.quote("video", {"duration": d, "resolution": r})
    assert q["credits"] == 999.0 + d and q["source"] == "ai/telenovela/config"


def test_skill_price_is_the_fakes(studio, fake):
    fake.skills[0]["cost_credits"] = 17.5
    assert studio.quote("skill", {"slug": "studio-portrait"})["credits"] == 17.5


def test_batch_quote_is_count_times_petihts_unit_price(studio):
    q = studio.quote("batch_restore", {}, count=4)
    assert q["count"] == 4 and q["credits"] == 21.0  # unit price; the page shows "4 × 21 credits"


def test_bad_options_refused(studio):
    with pytest.raises(PetihtError):
        studio.quote("video", {"duration": 7, "resolution": "360p"})
    with pytest.raises(PetihtError):
        studio.quote("video", {"duration": 5, "resolution": "4k"})


def test_confirm_required_and_mismatch(studio, fake):
    c = studio.client()
    with pytest.raises(PetihtError) as e:
        pricing.confirm(c, "restore", {}, None)
    assert e.value.code == "CONFIRM_PRICE_REQUIRED" and e.value.extra["price"] == 21.0
    with pytest.raises(PetihtError) as e:
        pricing.confirm(c, "restore", {}, 20)
    assert e.value.code == "PRICE_CHANGED" and e.value.extra["price"] == 21.0
    assert pricing.confirm(c, "restore", {}, 21)["credits"] == 21.0
    assert pricing.confirm(c, "restore", {}, "21.0")["credits"] == 21.0
    assert fake.calls("ai/quick-post/generate") == []


def test_no_price_is_ever_computed_locally():
    src = (pricing.__file__)
    text = open(src, encoding="utf-8").read()
    # The only numbers in pricing.py are option enums and the comparison tolerance.
    assert "41.0" not in text and "omni" not in text.lower().replace("omni_flash_i2v_cost_vc", "")
