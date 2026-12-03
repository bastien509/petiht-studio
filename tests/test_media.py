"""R14: gallery media for local and Petiht items: previews, full files, the cache, the rules."""
import io
import shutil
import subprocess
import time

import pytest
from PIL import Image

import studio.media as media_mod
from studio.media import MediaPreparing
from studio.petiht import PetihtError, sniff_image


def png_bytes(w=1600, h=1200, alpha=True):
    im = Image.new("RGBA" if alpha else "RGB", (w, h), (0, 32, 159, 200) if alpha else (0, 32, 159))
    for x in range(0, w, 40):
        for y in range(0, h, 40):
            im.putpixel((x, y), (245, 197, 24, 255) if alpha else (245, 197, 24))
    buf = io.BytesIO()
    im.save(buf, "PNG")
    return buf.getvalue()


def jpeg_bytes(w=900, h=600):
    buf = io.BytesIO()
    Image.new("RGB", (w, h), (210, 16, 52)).save(buf, "JPEG", quality=90)
    return buf.getvalue()


def local_photo(studio, data=None, kind="photo", ext="png"):
    cid = studio.creations.reserve_id()
    path = studio.store.creations_dir / f"{cid}.{ext}"
    path.write_bytes(data or png_bytes())
    studio.creations.add(kind=kind, tool="restore", title="t", prompt="", file=path, remote_url=None, cid=cid)
    return cid, path


def skill_run(fake, data=None):
    rid = fake.next_id()
    url = fake.store_file(f"ai_images/2026/12/skill_77_{rid}.png", data or png_bytes(1200, 900, alpha=False), "image/png")
    fake.runs[rid] = {"run_id": rid, "crid": f"crid{rid:08d}", "slug": "studio-portrait", "title": "Studio portrait",
                      "status": "done", "outputs": [{"url": url, "label": ""}], "cost": 15.0, "polls": 9, "created_at": "2026-12-01 10:00:00"}
    return f"sk-{rid}-0", url


def ppv_item(fake, poster=True, out=None):
    gid = fake.next_id()
    image = fake.store_file(f"petiht_pro/2026/12/ppv_77_{gid}_1234.jpg", jpeg_bytes(), "image/jpeg") if poster else ""
    fake.ppv[gid] = {"polls": 9, "fail": False, "prompt": "Lakou a", "feature": "kreyol", "duration": 5, "resolution": "360p",
                     "cost": 41.0, "created": "2026-12-01 09:00:00", "aspect": "9:16", "image": image,
                     "out": out or fake.store_file(f"petiht_pro/videos/2026/12/ppv_out_{gid}.mp4", b"\x00\x00\x00\x18ftypmp42" + b"v" * 4000, "video/mp4")}
    return f"pp-{gid}"


def requests_for(fake, part):
    return [p for p, _ in fake.media_requests if part in p]


def noisy_png(w=1600, h=1200):
    """Photo-like data (does not compress), like the 3.2 MB restored PNG seen in Kiro Crew."""
    import os

    buf = io.BytesIO()
    Image.frombytes("RGB", (w, h), os.urandom(w * h * 3)).save(buf, "PNG", compress_level=1)
    return buf.getvalue()


def test_local_photo_thumb_is_a_small_jpeg_and_full_is_the_original(studio):
    cid, path = local_photo(studio, data=noisy_png())
    assert path.stat().st_size > 3_000_000
    thumb = studio.media.thumb(cid)
    assert thumb.parent == studio.store.root / "cache" / "thumbs" and thumb.suffix == ".jpg"
    with Image.open(thumb) as im:
        assert im.format == "JPEG" and max(im.size) == 480 and im.size == (480, 360)
    assert thumb.stat().st_size < path.stat().st_size / 5
    assert studio.media.full(cid) == path
    # Cached: the second call does not rebuild it.
    mtime = thumb.stat().st_mtime_ns
    assert studio.media.thumb(cid).stat().st_mtime_ns == mtime


def test_without_pillow_the_original_is_the_preview(studio, monkeypatch):
    monkeypatch.setattr(media_mod, "Image", None)
    cid, path = local_photo(studio)
    assert studio.media.thumb(cid) == path


def test_a_broken_image_falls_back_to_the_original(studio):
    cid, path = local_photo(studio, data=b"\x89PNG\r\n\x1a\n" + b"broken" * 10)
    assert studio.media.thumb(cid) == path


def test_petiht_skill_picture_is_downloaded_once_cached_and_served(studio, fake):
    mid, url = skill_run(fake)
    thumb = studio.media.thumb(mid)
    with Image.open(thumb) as im:
        assert im.format == "JPEG" and max(im.size) == 480
    full = studio.media.full(mid)
    assert full.parent == studio.store.root / "cache" / "media"
    assert full.read_bytes() == fake.files[url.replace(fake.origin, "")][0]
    studio.media.thumb(mid)
    studio.media.full(mid)
    assert len(requests_for(fake, "/ai_images/")) == 1
    # No Petiht headers on media downloads.
    _, headers = fake.media_requests[0]
    assert "x-api-key" not in headers and "x-signature" not in headers and "x-auth-token" not in headers


def test_petiht_video_uses_petihts_picture_as_poster(studio, fake):
    mid = ppv_item(fake, poster=True)
    thumb = studio.media.thumb(mid)
    with Image.open(thumb) as im:
        assert im.format == "JPEG" and max(im.size) == 480
    # The poster did not need the video itself.
    assert requests_for(fake, "/videos/") == []
    full = studio.media.full(mid)
    assert full.suffix == ".mp4" and full.read_bytes().startswith(b"\x00\x00\x00\x18ftyp")
    assert len(requests_for(fake, "/videos/")) == 1


def test_petiht_video_without_picture_has_no_poster_and_is_not_downloaded_for_one(studio, fake):
    mid = ppv_item(fake, poster=False)
    with pytest.raises(PetihtError) as e:
        studio.media.thumb(mid)
    assert e.value.code == "NO_POSTER"
    assert requests_for(fake, "/videos/") == []


def test_foreign_media_host_is_refused_and_nothing_is_fetched(studio, fake):
    mid = ppv_item(fake, poster=False, out="https://evil.example/x.mp4")
    with pytest.raises(PetihtError) as e:
        studio.media.full(mid)
    assert e.value.code == "MEDIA_HOST_NOT_ALLOWED" and "evil.example" in e.value.message
    assert fake.media_requests == []


def test_size_cap_and_the_failure_is_remembered(studio, fake):
    mid, _ = skill_run(fake)
    studio.media.max_media = 100
    with pytest.raises(PetihtError) as e:
        studio.media.full(mid)
    assert "too large" in e.value.message
    with pytest.raises(PetihtError):
        studio.media.full(mid)
    assert len(requests_for(fake, "/ai_images/")) == 1  # not fetched again for 30 s
    assert list((studio.store.root / "cache" / "media").glob("*")) == []


def test_slow_download_answers_preparing_then_ready(studio, fake):
    mid, _ = skill_run(fake)
    fake.media_delay = 0.6
    studio.media.wait = 0.05
    with pytest.raises(MediaPreparing):
        studio.media.full(mid)
    with pytest.raises(MediaPreparing):
        studio.media.full(mid)  # still running: no second download
    end = time.time() + 10
    while time.time() < end:
        try:
            path = studio.media.full(mid)
            break
        except MediaPreparing:
            time.sleep(0.1)
    assert path.is_file()
    assert len(requests_for(fake, "/ai_images/")) == 1


def test_delete_local_copy_removes_its_preview(studio):
    cid, _ = local_photo(studio)
    thumb = studio.media.thumb(cid)
    assert thumb.is_file()
    studio.creations.delete_local(cid)
    assert not thumb.exists()


def test_cache_budget_removes_the_oldest(studio, fake):
    a, _ = skill_run(fake)
    b, _ = skill_run(fake)
    pa = studio.media.full(a)
    old = time.time() - 3600
    import os
    os.utime(pa, (old, old))
    studio.media.budget = pa.stat().st_size + 10  # room for one file
    pb = studio.media.full(b)
    assert pb.is_file() and not pa.exists()


def test_bad_ids_are_refused(studio):
    for bad in ("../credentials/petiht", "cr-xyz", "pp-", "sk-1", "job-0123456789abcdef"):
        with pytest.raises(PetihtError) as e:
            studio.media.full(bad)
        assert e.value.code == "NOT_FOUND"


def test_not_a_real_video_has_no_poster(studio):
    cid, _ = local_photo(studio, data=b"\x00\x00\x00\x18ftypmp42" + b"x" * 100, kind="video", ext="mp4")
    with pytest.raises(PetihtError) as e:
        studio.media.thumb(cid)
    assert e.value.code == "NO_POSTER"


@pytest.mark.skipif(not shutil.which("ffmpeg"), reason="ffmpeg not on PATH")
def test_local_video_poster_frame_with_ffmpeg(studio, tmp_path):
    mp4 = tmp_path / "clip.mp4"
    subprocess.run(["ffmpeg", "-nostdin", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc=size=640x360:rate=10:duration=1",
                    "-pix_fmt", "yuv420p", str(mp4)], check=True, timeout=60)
    cid, _ = local_photo(studio, data=mp4.read_bytes(), kind="video", ext="mp4")
    thumb = studio.media.thumb(cid)
    assert sniff_image(thumb.read_bytes()[:16]) == "jpg"
    with Image.open(thumb) as im:
        assert im.size == (480, 270)


def test_keep_a_copy_of_a_petiht_video_keeps_its_poster(studio, fake):
    mid = ppv_item(fake, poster=True)
    item = studio.creations.download(mid)
    assert item["hasLocal"]
    thumb = studio.media.thumb(item["id"])
    with Image.open(thumb) as im:
        assert im.format == "JPEG"
