"""R10: gallery of local copies plus the Petiht gallery, filters, keep/delete local copies."""
import base64

import pytest

from studio.petiht import PetihtError
from test_jobs import JPEG, wait


def make_video(studio):
    return wait(studio, studio.jobs.start("video", {"prompt": "Lakou a", "duration": 5, "resolution": "360p"}, confirm_price=41)["id"])


def make_restore(studio):
    pid = studio.add_photo("old.jpg", base64.b64encode(JPEG).decode())["photoId"]
    return wait(studio, studio.jobs.start("restore", {"photoId": pid}, confirm_price=21)["id"])


def test_empty_gallery(studio):
    out = studio.creations.list("all")
    assert out == {"items": [], "remoteError": None}


def test_local_and_remote_are_merged_without_duplicates(studio, fake):
    make_restore(studio)
    make_video(studio)
    # A video made on the phone: only in the Petiht gallery.
    fake.ppv[900] = {"polls": 9, "fail": False, "prompt": "From the phone", "feature": "kreyol", "duration": 5,
                     "resolution": "360p", "cost": 41.0, "created": "2026-12-01 09:00:00", "aspect": "9:16",
                     "out": fake.store_file("petiht_pro/videos/phone.mp4", b"\x00\x00\x00\x18ftypmp42" + b"0" * 20, "video/mp4")}
    items = studio.creations.list("all")["items"]
    assert [i["origin"] for i in items].count("local") == 2
    remote = [i for i in items if i["origin"] == "petiht"]
    assert [i["id"] for i in remote] == ["pp-900"]  # the studio-made video is not listed twice
    assert items[-1]["id"] == "pp-900"  # oldest last
    assert {i["kind"] for i in studio.creations.list("photos")["items"]} == {"photo"}
    assert {i["kind"] for i in studio.creations.list("videos")["items"]} == {"video"}
    assert studio.creations.list("episodes")["items"] == []
    with pytest.raises(PetihtError):
        studio.creations.list("music")


def test_keep_a_local_copy_of_a_petiht_item_then_delete_it(studio, fake, data_dir):
    fake.ppv[901] = {"polls": 9, "fail": False, "prompt": "Phone", "feature": "kreyol", "duration": 5, "resolution": "360p",
                     "cost": 41.0, "created": "2026-12-01 09:00:00", "aspect": "9:16",
                     "out": fake.store_file("petiht_pro/videos/p2.mp4", b"\x00\x00\x00\x18ftypmp42" + b"1" * 20, "video/mp4")}
    item = studio.creations.download("pp-901")
    assert item["hasLocal"] and item["origin"] == "local"
    f = studio.creations.file_path(item["id"])
    assert f.parent == data_dir / "creations" and f.suffix == ".mp4"
    # Listed once, as local.
    assert [i["id"] for i in studio.creations.list("videos")["items"]] == [item["id"]]
    out = studio.creations.delete_local(item["id"])
    assert out["hasLocal"] is False and not f.exists()
    # The Petiht link is kept; the copy can be fetched again.
    again = studio.creations.download(item["id"])
    assert again["hasLocal"]


def test_delete_local_only_touches_data_creations(studio, data_dir):
    j = make_restore(studio)
    cid = j["creationIds"][0]
    with pytest.raises(PetihtError):
        studio.creations.delete_local("../../credentials/petiht")
    studio.creations.delete_local(cid)
    assert (data_dir / "credentials" / "petiht.json").exists()


def test_media_on_a_foreign_host_is_not_downloaded(studio, fake):
    fake.ppv[902] = {"polls": 9, "fail": False, "prompt": "x", "feature": "kreyol", "duration": 5, "resolution": "360p",
                     "cost": 41.0, "created": "2026-12-01 09:00:00", "aspect": "9:16", "out": "https://evil.example/x.mp4"}
    with pytest.raises(PetihtError) as e:
        studio.creations.download("pp-902")
    assert e.value.code == "MEDIA_HOST_NOT_ALLOWED" and "evil.example" in e.value.message


def test_remote_error_does_not_hide_local_items(studio, fake):
    make_restore(studio)
    studio.creations.invalidate_remote()
    fake.stop()
    out = studio.creations.list("all")
    assert len(out["items"]) == 1 and out["remoteError"] == "PETIHT_UNREACHABLE"


def test_open_folder(studio, monkeypatch):
    monkeypatch.setenv("PETIHT_STUDIO_NO_OPEN", "1")
    assert studio.creations.open_folder() is True
