# Screenshots
All images here are made by the browser test in the **stub host** (`ui/test/`, fake data and drawn pictures), not in Kiro Crew:
```bash
cd ui && PS_SHOT_DIR=../docs/img node test/layout.test.mjs
```
| File | What it shows |
|---|---|
| `stub-host-video-panel.png` | The whole page at the end of the earlier checks: header with credits, command bar, all nine tool chips, the Telenovela episode panel with Petiht's price. |
| `stub-host-gallery.png` | Gallery cards with picture previews (local and Petiht items), play marks on videos and episodes, one video without a poster. |
| `stub-host-preview.png` | The large preview of a photo, with Download, Open folder and Close. |
| `stub-host-upload-single.png`, `stub-host-upload-batch.png` | Restore with one photo, and with three photos ("3 × 21 credits"). |
| `stub-host-story.png`, `stub-host-telenovela.png`, `stub-host-episode.png` | Story video; a Telenovela series; a written episode. |
| `stub-host-plan.png` | Content Crew: five plan cards with Petiht's price each, the total card (sum of Petiht's prices), Make all. |
| `stub-host-post.png` | The post preview: the photo, the caption, "Privacy: public on Petiht", Post to Petiht. |
| `stub-host-schedules.png` | Scheduled drops: two schedules with next run, last result, credits this week, caps, Pause, Run now, Delete. |
| `stub-host-schedule-form.png` | A new schedule: days, time in the browser's time zone, Petiht's price, caps, auto-post off, the one question before saving. |
| `stub-host-archive.png` | Family Archive: albums by year, restored tiles and one not restored, Retry. |
| `stub-host-before-after.png` | The large viewer's before/after slider. |
| `stub-host-halloween-bar.png` | The Halloween look on the command bar: the wand, the chip icons (potion, ghost, bat, cauldron, witch hat, jack-o'-lantern, moon, candle, spell book), the cobweb, the candle-yellow glow, ghosts passing. |
| `stub-host-writers-room.png` | Writers' Room: agent buttons, series bible, continuity check, an episode with its script and word budget. |
Recordings (not made by the browser test):

| File | What it shows |
|---|---|
| `7-two-looks.gif` | Petiht Studio in Petiht's own look and in the optional Halloween look (Settings → Appearance, off by default). |
| `8-tiktok-video.gif` | A seller's product photo becoming a short TikTok video: Story video, Petiht's price before anything is spent, the finished video in the gallery. |
| `9-scheduled-posts.gif` | A week of product posts with the Content Crew agent: the captions, one question before spending (21 credits for 3 photos), Monday's photo on the Petiht mobile feed. |

Not here: screenshots inside the Kiro Crew dashboard. The owner's own gallery holds personal photos, so none were taken from it during this build.
Rule for every image here: no purple (checked by `tests/test_ui_source.py` and the browser test), and no API key, secret, token or password visible.
