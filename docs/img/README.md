# Screenshots

All images here are made by the browser test in the **stub host** (`ui/test/`, fake data and drawn pictures), not in Kiro Crew:

```bash
cd ui && PS_SHOT_DIR=../docs/img node test/layout.test.mjs
```

| File | What it shows |
|---|---|
| `stub-host-video-panel.png` | The whole page: header with credits, command bar with "a 10 second video of my shop", Video picked, the Video panel with Petiht's price, the jobs strip, the top of the gallery. |
| `stub-host-gallery.png` | Gallery cards with picture previews (local and Petiht items), play marks on videos and episodes, one video without a poster. |
| `stub-host-preview.png` | The large preview of a photo, with Download, Open folder and Close (focus on Close). |
| `stub-host-upload-single.png` | Restore with one photo: thumbnail, file name, size, Replace, Remove, Add more. |
| `stub-host-upload-batch.png` | Restore with three photos: count, thumbnail grid with a Remove on each, "3 × 21 credits". |

Not here yet (placeholders): screenshots inside the Kiro Crew dashboard. The owner's own gallery holds personal photos, so none were taken from it during this build.

Rule for every image here: no purple (checked by `tests/test_ui_source.py`), and no API key, secret, token or password visible.
