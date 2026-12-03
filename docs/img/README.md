# Screenshots

| File | What it shows | Status |
|---|---|---|
| `stub-host-video-panel.png` | The page in the **stub host** of the layout test (fake data): command bar with "a 10 second video of my shop", Video picked, the Video panel with Petiht's price, the jobs strip and the gallery. Made by `PS_SHOT=../docs/img/stub-host-video-panel.png node test/layout.test.mjs` in `ui/`. | real, from the test harness |
| `in-kiro-crew-gallery.png` | The page inside the Kiro Crew dashboard, signed in, with the gallery. | placeholder: to take after the owner trusts and enables the app |
| `in-kiro-crew-restore-confirm.png` | Restore with a batch of photos and the "N × Petiht price" confirmation. | placeholder |
| `in-kiro-crew-settings.png` | Settings: API address, write-only key and secret, sign-in. | placeholder |
| `agent-mcp-price.png` | A Kiro Crew agent calling `petiht_make_video` and getting Petiht's price back before spending. | placeholder |

Rule for every image here: no purple (checked by `tests/test_ui_source.py`), and no API key, secret, token or password visible.
